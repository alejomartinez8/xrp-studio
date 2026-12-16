// Copyright (c) Experiential Inc. and other XRP contributors.
// Open Source Software; you can modify and share it under the terms of the
// GNU General Public License v.3.
// See https://www.gnu.org/licenses/
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
// See the GNU General Public License for more details
import Connection from '@/connections/connection';
import { FolderItem, Versions } from '@/utils/types';
import AppMgr, { EventType } from '@/managers/appmgr';
import { ConnectionType } from '@/utils/types';
import logger from '@/utils/logger';
import { firmwareLoaderUrl } from '@/utils/firmware-loader';

declare global {
    interface Window {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<any>;
    }
  }

/**
 * CommandsToXRPMgr - manages routines that send commands to the XRP REPL
 **/
export class CommandToXRPMgr {
    private static instance: CommandToXRPMgr;
    private cmdLogger = logger.child({module: 'command'})
    // private xrpDataMgr: XRPDataMgr = XRPDataMgr.getInstance();
    private connection: Connection | null = null;

    //private DIR_DATA: string[] | undefined;
    //private DIR_STRUCT: any; // TODO: unsure of type
    //private DIR_INDEX: number = 0;
    //private LAST_RUN: string | undefined;

    private PROCESSOR: number | undefined = undefined;
    private lastRun: string | undefined = undefined;

    public BUSY: boolean = false;

    // Set true so most terminal output gets passed to javascript terminal
    private DEBUG_CONSOLE_ON: boolean = true;
    private HAS_MICROPYTHON: boolean = false;
    private is_XRP_MP: boolean = false;
    private is_NanoXRP: boolean = false;

    phewList = ["__init__.py","dns.py","logging.py","server.py","template.py"];
    bleList = ["__init__.py","blerepl.py", "ble_uart_peripheral.py", "isrunning"] 
    XRPId:string | undefined = undefined;

    public CommandsToXRPMgr() {
        //constructor
        //resetTerminal
        //clearIsRunning
        //batteryVoltage
        //checkIfNeedUpdate
        //getVersionInfo
       
        //getOnBoardFSTree
        //deleteFileOrDir
        //renameFile
        //downloadFile
        //buildPath
        //uploadFile
        //uploadFiles
        //getFileContents
        //checkFileExists (do we need this?)
        
        //updateMainFile 
        //executeLines
        //resetBot
    }

    public static getInstance(): CommandToXRPMgr {
        if (!CommandToXRPMgr.instance) {
            CommandToXRPMgr.instance = new CommandToXRPMgr();
        }
        return this.instance;
    }

    /**
     * setConnection - set the proper connection for the command to work with
     * @param connection 
     */
    public setConnection(connection: Connection) {
        this.connection = connection;
    }

    /*** Initial utilities  ***/

    // if we attached via the cable then make sure we are not trying to output to via the BLE
    async resetTerminal() {
        if (this.BUSY == true) {
            return;
        }
        this.BUSY = true;

        const cmd = "import os\n" +
            "os.dupterm(None)\n";
      
        await this.connection?.writeUtilityCmdRaw(cmd, true, 1);

        await this.connection?.getToNormal(3);
        this.BUSY = false;
    }

    /**
     * restoreBleTerminal - undo resetTerminal: put the Bluetooth REPL back on
     * dupterm. Run over the cable when Switch to Bluetooth starts, before the
     * cable comes out: once the Bluetooth REPL is detached nothing sent over
     * Bluetooth reaches the REPL, so this can't be done from that side.
     * The newer BLE code keeps its stream in ble.blerepl.stream; the older
     * code doesn't, so a new stream is made on its uart.
     */
    async restoreBleTerminal() {
        if (this.BUSY == true) {
            return;
        }
        this.BUSY = true;

        const cmd = "import os, sys\n" +
            "m = sys.modules.get('ble.blerepl')\n" +
            "if m:\n" +
            "    s = getattr(m, 'stream', None)\n" +
            "    if s is None and getattr(m, 'uart', None) is not None:\n" +
            "        s = m.BLEUARTStream(m.uart)\n" +
            "    if s is not None:\n" +
            "        os.dupterm(s, 0)\n";

        await this.connection?.writeUtilityCmdRaw(cmd, true, 1);

        await this.connection?.getToNormal(3);
        this.BUSY = false;
    }

    /**
     * prepareBluetoothSwitch - get the robot ready to leave the cable, while
     * the cable is still in (Switch to Bluetooth).
     *
     * 1. Put the Bluetooth REPL back (restoreBleTerminal).
     * 2. Drop DTR on the USB port. MicroPython counts its USB serial as
     *    connected while DTR is up, and nothing clears that when the cable is
     *    pulled: the robot keeps running on battery and every print then waits
     *    out the 500 ms USB timeout once the buffer is full (measured: ~0.5 s
     *    per write, ~100 s to connect over Bluetooth). With DTR dropped first
     *    it marks the serial disconnected and clears its buffer, so unplugging
     *    leaves nothing stuck (tested on an RP2040 and an RP2350). The port
     *    stays open, so the dialog still sees the cable until it is pulled.
     */
    async prepareBluetoothSwitch() {
        await this.restoreBleTerminal();
        await this.connection?.setDataTerminalReady(false);
    }

    /** cancelBluetoothSwitch - Switch to Bluetooth was cancelled: carry on over the cable. */
    async cancelBluetoothSwitch() {
        await this.connection?.setDataTerminalReady(true);
    }

    async clearIsRunning() {
        if (this.BUSY == true) {
            return;
        }
        this.BUSY = true;
        if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug("fcg: in clearIsRunning");;


        // Got through and make sure entire path already exists
        const cmd = "import sys\n" +
            "FILE_PATH = '/lib/ble/isrunning'\n" +
            "try:\n" +
            "   with open(FILE_PATH, 'r+b') as file:\n" +
            "      file.write(b'\\x00')\n" +
            "except Exception as err:\n" +
            "    print('Some kind of error clearing is running..' + err)\n";

        await this.connection?.writeUtilityCmdRaw(cmd, true, 1);

        // Get back into normal mode and omit the 3 lines from the normal message,
        // don't want to repeat (assumes already on a normal prompt)
        await this.connection?.getToNormal(3);

        this.BUSY = false;
        if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug("fcg: out of clearIsRunning");
    }

    public async batteryVoltage(): Promise<number> {
        if (this.BUSY == true) {
            return 0;
        }
        this.BUSY = true;

        let vpin = '28';
        if (this.is_XRP_MP) {
            vpin = "'BOARD_VIN_MEASURE'";
        }

        const cmd = 'from machine import ADC, Pin\n' + 'print(ADC(Pin(' + vpin + ')).read_u16())\n';

        const hiddenLines = await this.connection?.writeUtilityCmdRaw(cmd, true, 1);

        await this.connection?.getToNormal(3);
        this.BUSY = false;
        const value = parseInt(hiddenLines![0].substring(2)); //get the string after the OK
        return value / ((1024 * 64) / 14); //the voltage ADC is 64k (RP2040 ADC is 0-4095 but micropython adjusts it to 0 - 64K) And while the voltage is a max of 11V, the divider comes out close to 14V
    }

    // Prints exactly 5 lines: MicroPython version, machine name, XRPLib
    // version (or ERROR ...), unique id, and "CTRLC <n>". See parseVersionInfo.
    private static readonly VERSION_INFO_CMD =
            'import os\n' +
            'import sys\n' +
            'import machine\n' +
            'print(sys.implementation[1])\n' +
            'print(sys.implementation[2])\n' +
            'try:\n' +
            '    f = open("/lib/XRPLib/version.py", "r")\n' +
            '    while True:\n' +
            '        line = f.readline()\n' +
            '        if len(line) == 0:\n' +
            '            print("ERROR EOF")\n' +
            '            break\n' +
            '        if "__version__ = " in line:\n' +
            // eslint-disable-next-line no-useless-escape
            "            print(line.split('\\\'')[1])\n" +
            '            break\n' +
            'except:\n' +
            '    print("ERROR EX")\n' +
            "print(''.join(['{:02x}'.format(b) for b in machine.unique_id()]))\n" +
            // Ctrl-C over Bluetooth support (0 = older BLE code: STOP must reboot).
            // sys.modules, not import: importing ble.blerepl would start BLE.
            "print('CTRLC', getattr(sys.modules.get('ble.blerepl'), 'CTRL_C_STOP', 0))" + "\n";

    public async getVersionInfo(): Promise<(string | undefined)[]> {
        if (this.BUSY == true) {
            return [];
        }
        this.BUSY = true;
        if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug('fcg: in getVersionInfo');

        const hiddenLines = await this.connection?.writeUtilityCmdRaw(CommandToXRPMgr.VERSION_INFO_CMD, true, 1);

        await this.connection?.getToNormal(3);
        this.BUSY = false;
        if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug('fcg: out of getVerionINfo');

        return this.parseVersionInfo(hiddenLines);
    }

    /**
     * parseVersionInfo - read VERSION_INFO_CMD's output (first line still
     * starting with the raw REPL's "OK") and set the processor / NanoXRP /
     * XRP-MicroPython flags and the Ctrl-C support version from it.
     * @returns [MicroPython version, XRPLib version, unique id, machine name], or [] on error
     */
    private parseVersionInfo(hiddenLines: string[] | undefined): (string | undefined)[] {
        const ctrlCLine = hiddenLines?.find((line) => line.includes('CTRLC '));
        const ctrlCMatch = ctrlCLine ? /CTRLC (\d+)/.exec(ctrlCLine) : null;
        this.connection?.setCtrlCStopVersion(ctrlCMatch ? Number(ctrlCMatch[1]) : undefined);

        if (hiddenLines != undefined && hiddenLines.length > 0) {
            if (hiddenLines[0].substring(2) != 'ERROR') {
                // Always recompute from the live version string: checkIfNeedUpdate
                // resets is_NanoXRP on every new attach, and the user may have
                // swapped boards since PROCESSOR was last set.
                if (hiddenLines[1].includes('RP2350')) {
                    this.PROCESSOR = 2350;
                    this.is_NanoXRP = false;
                    this.connection?.setNanoXRP(false);
                } else if (hiddenLines[1].includes('RP2040')) {
                    this.PROCESSOR = 2040;
                    this.is_NanoXRP = hiddenLines[1].includes('NanoXRP');
                    // Session-scoped flag: once we've connected to a NanoXRP in
                    // this session, the firmware loader shows the NanoXRP card
                    // for the rest of the session. Cleared on a fresh page load.
                    if (this.is_NanoXRP) sessionStorage.setItem('xrpNanoSeen', 'true');
                    this.connection?.setNanoXRP(this.is_NanoXRP);
                }
                if(hiddenLines[1].includes('XRP')){ //is this an XRP version of microPython?
                    this.is_XRP_MP = true;
                }
                return [
                    hiddenLines[0].substring(2),
                    hiddenLines[2],
                    hiddenLines[3],
                    hiddenLines[1],
                ];
            } else {
                console.error('Error getting version information');
                return [];
            }
        }
        return [];
    }

    /**
     * getBoardId - map the connected XRP's processor to the firmware-loader board id.
     * RP2040 boards are the "xrp-beta" (or "xrp-nano" for the NanoXRP variant);
     * everything else (RP2350) is "xrp-2350".
     */
    public getBoardId(): string {
        if (this.PROCESSOR !== 2040) {
            return 'xrp-2350';
        }
        return this.is_NanoXRP ? 'xrp-nano' : 'xrp-beta';
    }

    /**
     * resolveVersionFromIndex - look up a version entry's `version` string from a
     * firmware-loader version registry (index.json) by its friendly id.
     */
    private async resolveVersionFromIndex(
        indexUrl: string,
        friendlyId: string | undefined,
    ): Promise<string | undefined> {
        if (!friendlyId) return undefined;
        try {
            const response = await fetch(indexUrl);
            if (!response.ok) return undefined;
            const json = await response.json();
            const versions: { id?: string; version?: string }[] = Array.isArray(json?.versions)
                ? json.versions
                : [];
            const entry = versions.find((v) => v?.id === friendlyId);
            return entry && typeof entry.version === 'string' ? entry.version : undefined;
        } catch (e) {
            console.error('Error reading version registry', indexUrl, e);
            return undefined;
        }
    }

    /**
     * getBoardCanonicalVersions - resolve the available MicroPython and XRPLib
     * versions for the connected board from the firmware-loader manifests.
     *
     * The board's canonical MicroPython project.json declares which MicroPython
     * firmware (`micropython` friendly id) and which XRPLib (`xrplib` friendly
     * id) are current. Those ids are resolved to version strings via the
     * per-board micropython/index.json and the shared XRPLib/index.json. These
     * are the versions compared against the on-device values to decide whether
     * an update is available.
     */
    private async getBoardCanonicalVersions(): Promise<{
        micropythonVersion: string | undefined;
        xrplibVersion: string | undefined;
    }> {
        const boardId = this.getBoardId();
        const projectUrl = firmwareLoaderUrl(`boards/${boardId}/micropython/project.json`);
        try {
            const response = await fetch(projectUrl);
            if (!response.ok) {
                return { micropythonVersion: undefined, xrplibVersion: undefined };
            }
            const project = await response.json();
            const micropythonVersion = await this.resolveVersionFromIndex(
                firmwareLoaderUrl(`boards/${boardId}/micropython-firmware/index.json`),
                typeof project.micropython === 'string' ? project.micropython : undefined,
            );
            const xrplibVersion = await this.resolveVersionFromIndex(
                firmwareLoaderUrl('boards/XRPLib/index.json'),
                typeof project.xrplib === 'string' ? project.xrplib : undefined,
            );
            return { micropythonVersion, xrplibVersion };
        } catch (e) {
            console.error('Error reading board canonical versions:', e);
            return { micropythonVersion: undefined, xrplibVersion: undefined };
        }
    }

    /**
     * checkIfNeedUpdate - read the XRP's versions and flag any updates.
     * @param versionLines VERSION_INFO_CMD output already read (by
     *   readConnectInfo); when left out, it is read from the XRP here.
     */
    async checkIfNeedUpdate(versionLines?: string[]):Promise<string | undefined> {
        //This is only called when a new XRP is attached. Reset a few variables.
        this.XRPId = undefined;
        this.lastRun = undefined;
        this.HAS_MICROPYTHON = true;    // this is set after connection is successful
        this.is_NanoXRP = false;
        this.connection?.setNanoXRP(false);

        //get version information from the XRP
        const info = versionLines ? this.parseVersionInfo(versionLines) : await this.getVersionInfo();

        if (info == undefined || info[0] == undefined || info[1] == undefined) {
            return this.XRPId; //this happens if the XRP is rebooting we are under BLE and no other way to stop it.
        }

        this.XRPId = info[2]; //store off the unique ID for this XRP

        info[0] = info[0]!.replace(/[()]/g, "").replace(/,\s/g, "."); //convert to a semantic version

        // Available versions for this board are declared in the firmware-loader
        // manifests: the per-board micropython/index.json (MicroPython firmware)
        // and the shared XRPLib/index.json (library), selected by the friendly
        // ids in the board's canonical MicroPython project.json.
        const { micropythonVersion, xrplibVersion } = await this.getBoardCanonicalVersions();

        //if the microPython is out of date
        if (
            micropythonVersion !== undefined &&
            this.isVersionNewer(micropythonVersion.split(".").map(Number), info[0]!)
        ) {
            // Need to update MicroPython
            const mpVersions : Versions = {
                currentVersion: info[0]!,
                newVersion: micropythonVersion,
            }
            AppMgr.getInstance().emit(EventType.EVENT_MICROPYTHON_UPDATE, JSON.stringify(mpVersions));
            return this.XRPId;
        }

        // Compare the on-device /lib/XRPLib/version.py value (info[1]) against the
        // XRPLib version the board's MicroPython project references.
        if (xrplibVersion === undefined) {
            return this.XRPId; //can't determine the available version; skip the indicator.
        }
        const xrplibParts = xrplibVersion.split(".").map(Number);

        //if no library or the library is out of date
        if (Number.isNaN(parseFloat(info[1] as string)) || this.isVersionNewer(xrplibParts, info[1] as string)) {
            //from now on we can only update the library if we are on an XRP version of the microPython firmware
            if(!this.is_XRP_MP){
                AppMgr.getInstance().emit(EventType.EVENT_MUST_UPDATE_MICROPYTHON, '');
            }
            if (info[1]) {
                const versions : Versions = {
                    currentVersion: (info[1] as string) === "ERROR EX" ? "None" : info[1] as string,
                    newVersion: xrplibVersion
                }
                AppMgr.getInstance().emit(EventType.EVENT_XRPLIB_UPDATE, JSON.stringify(versions)); 
            }
        }
        return this.XRPId;
    }

    isVersionNewer(v1: string | number[], v2: string) {
          if(typeof v1 == "string"){
              return false;
          }
        const v1parts = v1;
        const v2parts = v2.split('.').map(Number);

        while (v1parts.length < v2parts.length) v1parts.push(0);
        while (v2parts.length < v1parts.length) v2parts.push(0);

        for (let i = 0; i < v1parts.length; ++i) {
            if (v1parts[i] > v2parts[i]) {
                return true;
            } else if (v1parts[i] < v2parts[i]) {
                return false;
            }
        }
        return false;
    }

    /**
     * Set RP2040 vs RP2350 before UF2 install when the user has not connected yet
     * (getVersionInfo would not have run). isNanoXRP distinguishes the NanoXRP
     * from the beta board (both RP2040).
     */
    public setProcessorTypeForFirmwareLoader(processor: 2040 | 2350, isNanoXRP: boolean = false) {
        this.PROCESSOR = processor;
        this.is_NanoXRP = processor === 2040 && isNanoXRP;
        this.connection?.setNanoXRP(this.is_NanoXRP);
    }

    /**
     * Copy project files described by a firmware-loader project.json manifest.
     *
     * Each entry in `urls` is `[deviceDestination, sourcePathRelativeToProjectDir]`:
     *   - `deviceDestination` is the absolute path written to the XRP filesystem
     *     (e.g. "/lib/XRPLib/__init__.py" or "/XRPExamples/foo.py").
     *   - `sourcePathRelativeToProjectDir` is the file's path inside the project
     *     directory (e.g. "XRPLib/__init__.py"); it is passed to `resolveSourceUrl`
     *     to obtain the actual fetch URL.
     *
     * The caller (firmware-install-wizard) supplies `resolveSourceUrl` so this
     * manager stays unaware of where the project tree lives on disk.
     */
    async updateLibraryFromFirmwareManifest(
        urls: [string, string][],
        version: string | undefined,
        resolveSourceUrl: (sourceRelativePath: string) => string,
        onProgressPercent?: (pct: number) => void,
    ) {
        const versionLabel =
            version && version.length > 0 && version.toUpperCase() !== 'TBD' ? version : undefined;
        const versionParts = versionLabel?.split('.') ?? [];
        const cacheToken =
            versionParts.length >= 3 ? versionParts[2]! : versionLabel ?? String(Date.now());

        const totalSteps = urls.length + (versionLabel !== undefined ? 1 : 0);
        if (totalSteps === 0) {
            return;
        }

        const emitProgress = (pct: number) => {
            AppMgr.getInstance().emit(EventType.EVENT_PROGRESS, String(Math.round(pct)));
            onProgressPercent?.(pct);
        };

        emitProgress(0);
        const percent_per = 99 / totalSteps;
        let cur_percent = percent_per;

        // Wipe well-known library directories before re-populating so removed files
        // don't linger on the device. Only delete dirs that actually appear in the
        // manifest, and only well-known ones to avoid clobbering user files.
        const wipeDirs = ['/lib/XRPLib', '/lib/AgXRPLib', '/lib/ble', '/lib/phew'];
        const destStartsWithDir = (dest: string, dir: string): boolean => {
            const prefix = dir.endsWith('/') ? dir : dir + '/';
            return dest === dir || dest.startsWith(prefix) || dest.startsWith(prefix.slice(1));
        };
        for (const dir of wipeDirs) {
            if (urls.some(([dest]) => destStartsWithDir(dest, dir))) {
                // Skip the per-delete FS-tree walk; getOnBoardFSTree() runs once at the end.
                await this.deleteFileOrDir(dir, false);
            }
        }

        // Build each unique destination directory once instead of once per file.
        const uniqueDirs = new Set<string>();
        for (const [deviceDest] of urls) {
            uniqueDirs.add(deviceDest.substring(0, deviceDest.lastIndexOf('/')));
        }
        for (const dir of uniqueDirs) {
            await this.buildPath(dir);
        }

        for (let i = 0; i < urls.length; i++) {
            const [deviceDest, sourceRel] = urls[i];
            const fetchUrl = resolveSourceUrl(sourceRel) + '?version=' + cacheToken;
            await this.uploadFile(deviceDest, await this.downloadFile(fetchUrl), false, false);
            emitProgress(cur_percent);
            cur_percent += percent_per;
        }

        if (versionLabel !== undefined) {
            await this.uploadFile(
                'lib/XRPLib/version.py',
                "__version__ = '" +
                    versionLabel.replace(/\\/g, '\\\\').replace(/'/g, "\\'") +
                    "'\n",
            );
            emitProgress(cur_percent);
            cur_percent += percent_per;
        }

        emitProgress(100);
        await this.getOnBoardFSTree();
    }

    async restartXRP() {
        await this.connection?.writeToDevice(this.connection!.CTRL_CMD_SOFTRESET);
    }

    async enterBootSelect() {
        if (this.HAS_MICROPYTHON) {
            const cmd = "import machine\n" +
                "machine.bootloader()\n";

            await this.connection?.getToRaw();

            this.connection?.startReaduntil("OK");
            await this.connection?.writeToDevice(cmd + this.connection!.CTRL_CMD_SOFTRESET);
        }
    }

    /**
     * Fetch a file from the web server as raw bytes.
     *
     * Returns a Uint8Array (not a string) so binary files such as fonts or
     * UF2 blobs survive the round-trip. Text files are unaffected because
     * uploadFile accepts a Uint8Array directly and writes it to the board
     * verbatim. Previously this used response.text(), which UTF-8-decoded
     * the body and silently corrupted any byte > 0x7F (binary files and
     * non-ASCII text alike).
     */
    async downloadFile(filePath: string): Promise<Uint8Array> {
        const response = await fetch(filePath);

        if (response.status != 200) {
            throw new Error("Server Error");
        }
        const buf = await response.arrayBuffer();
        return new Uint8Array(buf);
    }
    
    /*** File Routines  ***/

    async getInstalledDrivers(): Promise<string[]> {
        const installedDrivers: string[] = [];
        if (this.BUSY == true) {
            return installedDrivers;
        }
        this.BUSY = true;
        if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug("fcg: in getInstalledDrivers");

        const cmd = "import os\n" +
            "try:\n" +
            "    files = os.listdir('lib')\n" +
            "    for file in files:\n" +
            "        print(file)\n" +
            "except Exception as err:\n" +
            "    print('Some kind of error while listing drivers...' + err)\n";

        const hiddenLines = await this.connection?.writeUtilityCmdRaw(cmd, true, 1);

        await this.connection?.getToNormal(3);
        this.BUSY = false;
        if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug("fcg: out of getInstalledDrivers");

        if (hiddenLines != undefined && hiddenLines.length > 0) {
            hiddenLines[0] = hiddenLines[0].substring(2); //remove the first line which is the OK
            for (let i = 0; i < hiddenLines.length; i++) {
                installedDrivers.push(hiddenLines[i]);
            }
        }
        return installedDrivers;
    }

    // Walk the on-board filesystem and print it on one line. The format is
    // tokens joined by '/', which can't appear in a file name:
    //   F<name> = file, D<name> = directory (its contents follow),
    //   empty token ('//') = end of that directory.
    // e.g. "Fmain.py/Dlib/Fa.py/DXRPLib/Fb.py///Fz.py"
    // os.ilistdir gives each entry's type, so there is no os.stat per entry
    // (on an RP2040 the stats were ~90% of the time), and the output is
    // ~35% smaller than the old "parent,index,type,name;" format.
    // Keep it a single print: the older BLE REPL can drop a 200-byte chunk
    // when output comes in many small writes.
    private static readonly FS_TREE_CMD =
        "import os,gc\n" +
        "gc.collect()\n" +  //this is needed for the ble it seems like we run out of memory otherwise
        "o=[]\n" +
        "def w(p):\n" +
        " for e in os.ilistdir(p):\n" +
        "  n=e[0]\n" +
        "  if e[1]==16384:\n" +
        "   o.append('D'+n);w(p+'/'+n);o.append('')\n" +
        "  else:o.append('F'+n)\n" +
        "w('')\n" +
        "print('/'.join(o))\n" +
        "del o,w\n" +
        // then the space used: block size, total blocks, free blocks
        "a=os.statvfs('/')\n" +
        "print(a[0],a[2],a[3])\n";

    /**
     * applyFsTree - build the folder tree and the storage numbers from
     * FS_TREE_CMD's two output lines (first line still starting with "OK").
     * @returns the tree as JSON (what EVENT_FILESYS sends)
     */
    private applyFsTree(lines: string[]): string {
        this.changeToJSON(lines);
        const szData = lines[1].split(' ');
        this.calculateAvaiableSpace(parseInt(szData[0]), parseInt(szData[1]), parseInt(szData[2]));
        return JSON.stringify(this.treeData);
    }

    /**
     * readConnectInfo - everything a new connection needs from the XRP in one
     * raw REPL command, instead of four (file tree, clear isrunning, version
     * info, plugins.json): over Bluetooth each one costs a raw REPL round trip
     * of ~0.7-1.2 s. Emits the file tree like getOnBoardFSTree, and leaves the
     * XRP at the normal prompt with the banner shown in the shell.
     * @returns the version-info lines (for checkIfNeedUpdate) and the
     *   plugins.json text (null = no file, undefined = couldn't read it), or
     *   undefined if the command failed (the caller then does the steps one by one)
     */
    async readConnectInfo(): Promise<{ versionLines: string[]; pluginsJson: string | null | undefined } | undefined> {
        if (this.BUSY == true) {
            return undefined;
        }
        this.BUSY = true;

        const DONE = '###CONNECT INFO DONE###';
        const body =
            CommandToXRPMgr.FS_TREE_CMD +
            // clear the "don't auto-run main" flag set by ##XRPSTOP## (see clearIsRunning)
            "try:\n" +
            "    with open('/lib/ble/isrunning', 'r+b') as file:\n" +
            "        file.write(b'\\x00')\n" +
            "except Exception:\n" +
            "    pass\n" +
            "print('VERSION')\n" +
            CommandToXRPMgr.VERSION_INFO_CMD +
            // plugins.json as one JSON string, so its newlines and any '>' can't
            // be mistaken for REPL output
            "try:\n" +
            "    import json\n" +
            "    with open('/lib/plugins/plugins.json') as f:\n" +
            "        print('PLUGINS', json.dumps(f.read()))\n" +
            "except OSError:\n" +
            "    print('PLUGINS null')\n" +
            "except Exception:\n" +
            "    print('PLUGINS ERR')\n";
        // The end marker is written in a finally, so an error part way still
        // ends the read at once (instead of waiting for the idle timeout).
        const cmd = "import sys\ntry:\n" +
            body.split('\n').map((l) => (l.length > 0 ? '    ' + l : l)).join('\n') +
            "finally:\n    sys.stdout.write('" + DONE + "')\n";

        const lines = await this.connection?.writeUtilityCmdRaw(cmd, true, 1, DONE);

        let result: { versionLines: string[]; pluginsJson: string | null | undefined } | undefined;
        const v = lines ? lines.indexOf('VERSION') : -1;
        if (lines && lines.length >= 2 && lines[0].startsWith('OK') && v >= 2 && v + 5 < lines.length) {
            AppMgr.getInstance().emit(EventType.EVENT_FILESYS, this.applyFsTree(lines));
            const plugins = lines.find((l) => l.startsWith('PLUGINS '))?.slice(8);
            let pluginsJson: string | null | undefined = undefined;
            try {
                pluginsJson = plugins === 'null' ? null : plugins && plugins !== 'ERR' ? JSON.parse(plugins) : undefined;
            } catch {
                pluginsJson = undefined;
            }
            result = { versionLines: ['OK' + lines[v + 1], ...lines.slice(v + 2, v + 6)], pluginsJson };
            // the command ended at the raw REPL prompt: straight to normal mode,
            // showing the banner in the shell
            await this.connection?.getToNormalFromRaw(0);
        } else {
            await this.connection?.getToNormal(3);
        }
        this.BUSY = false;
        return result;
    }

    async getOnBoardFSTree(notify: boolean = true) : Promise<string> {
        if (this.BUSY == true) {
            return "";
        }
        if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug("fcg: in getOnBoardFSTree");

        this.BUSY = true;

        //window.setPercent(1, "Fetching filesystem...");

        //window.setPercent(25, "Fetching filesystem...");
        const hiddenLines: string[] | undefined = await this.connection?.writeUtilityCmdRaw(CommandToXRPMgr.FS_TREE_CMD, true, 1);

        if (hiddenLines != undefined && hiddenLines.length > 0) {
            const fsData = this.applyFsTree(hiddenLines);
            if (notify) {
                AppMgr.getInstance().emit(EventType.EVENT_FILESYS, fsData);
            } else {
                // The read ended at the raw REPL's '>' prompt, so go straight to
                // normal mode (skips getToRaw's extra Ctrl-C/Ctrl-A round trip)
                await this.connection?.getToNormalFromRaw(3);
                this.BUSY = false;
                return fsData;
            }
            await this.connection?.getToNormalFromRaw(3);
            this.BUSY = false;
            if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug("fcg: out of getOnBoardFSTree");
            return "";
        }

        //window.setPercent(65, "Fetching filesystem...");

        // Get back into normal mode and omit the 3 lines from the normal message,
        // don't want to repeat (assumes already on a normal prompt)
        await this.connection?.getToNormal(3);
        this.BUSY = false;
        if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug("fcg: out of getOnBoardFSTree");
        //window.setPercent(100);
        //window.resetPercentDelay();
        return "";
    }

    calculateAvaiableSpace(blockSizeBytes: number, totalBlockCount: number, totalBlocksFree: number) {
        const totalBytes = blockSizeBytes * totalBlockCount;
        const freeBytes = blockSizeBytes * totalBlocksFree;
        const usedBytes = totalBytes - freeBytes;
        const percent = Math.round((usedBytes / totalBytes) * 100);
        const usedTotal = usedBytes / 1000000;
        const totalTotal = totalBytes / 1000000;
        const storageCapacity = {
            used: usedTotal.toFixed(2),
            total: totalTotal.toFixed(2),
            percent: percent
        }
        AppMgr.getInstance().emit(EventType.EVENT_FILESYS_STORAGE, JSON.stringify(storageCapacity));
    }

    // Initial tree structure
    treeData: FolderItem[] = [];

    // Build treeData from the getOnBoardFSTree listing (see the format there).
    // Each item's path is the directory that holds it ("/" at the top), as
    // before; ids are the item's full path, so they are unique.
    changeToJSON(data: string[]) {
        const root: FolderItem = {
            id: "root",
            name: "/",
            isReadOnly: false,
            path: "/",
            children: []
        };
        this.treeData = [root];

        const line = data[0].startsWith("OK") ? data[0].slice(2) : data[0];
        if (line.length == 0) {
            return; // empty filesystem
        }

        const stack: FolderItem[] = [root];
        for (const tok of line.split('/')) {
            const parent = stack[stack.length - 1];
            if (tok.length == 0) {
                if (stack.length > 1) stack.pop(); // end of a directory
                continue;
            }
            const name = tok.slice(1);
            const dirPath = parent === root ? "/" : parent.path + (parent.path === "/" ? "" : "/") + parent.name;
            const fullPath = (dirPath === "/" ? "" : dirPath) + "/" + name;
            if (tok[0] == 'D') {
                const dir: FolderItem = { id: fullPath, name: name, isReadOnly: false, path: dirPath, children: [] };
                parent.children?.push(dir);
                stack.push(dir);
            } else if (fullPath != "/main.py") { //TODO:if we want a setting to show /main.py then here is the location
                parent.children?.push({ id: fullPath, name: name, isReadOnly: false, path: dirPath, children: null });
            }
        }
    }

    async renameFile(oldPath: string, newName: string) {
        if (oldPath != undefined && newName != undefined && newName != null && newName != "") {
            if (this.BUSY == true) {
                return;
            }
            this.BUSY = true;
            //window.setPercent?.(1, "Renaming file..."); TODO:

            let newPath;
            if (newName.includes('/')) {
                newPath = newName;
            } else {
                newPath = oldPath.substring(0, oldPath.lastIndexOf("/") + 1) + newName;
            }
            const cmd = "import uos\n" +
                "exists = 1\n" +
                "try:\n" +
                "   f = open('" + newPath + "', 'r')\n" +
                "   exists = 1\n" +
                "   f.close()\n" +
                "except  OSError:\n" +
                "   exists = 0\n" +
                "if exists == 0:\n" +
                "   uos.rename('" + oldPath + "', '" + newPath + "')\n" +
                "   print('no_rename_error')\n" +
                "else:\n" +
                "   print('rename_error')\n";

            //window.setPercent?.(2); TODO:
            await this.connection?.writeUtilityCmdRaw(cmd, true, 1);
            //window.setPercent?.(55); TODO:

            // Get back into normal mode and omit the 3 lines from the normal message,
            // don't want to repeat (assumes already on a normal prompt)
            await this.connection?.getToNormal(3);
            this.BUSY = false;

            // Make sure to update the filesystem after modifying it
            await this.getOnBoardFSTree();
            //window.setPercent?.(100); TODO:
            //window.resetPercentDelay?.();
        }
    }

    async buildPath(path: string) {
        if (this.BUSY == true) {
            return;
        }
        this.BUSY = true;
        if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug("fcg: in buildPath");;


        // Got through and make sure entire path already exists
        const cmd = "import uos\n" +
            "try:\n" +
            "    path = '" + path + "'\n" +
            "    path = path.split('/')\n" +
            "    builtPath = path[0]\n" +
            "    for i in range(1, len(path)+1):\n" +
            "        try:\n" +
            "            uos.mkdir(builtPath)\n" +
            "        except OSError:\n" +
            "            print('Directory already exists, did not make a new folder')\n" +
            "        if i < len(path):\n" +
            "            builtPath = builtPath + '/' + path[i]\n" +
            "except Exception as err:\n" +
            "    print('Some kind of error while building path...' + err)\n";

        await this.connection?.writeUtilityCmdRaw(cmd, true, 1);

        // Get back into normal mode and omit the 3 lines from the normal message,
        // don't want to repeat (assumes already on a normal prompt)
        await this.connection?.getToNormal(3);

        this.BUSY = false;
        if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug("fcg: out of buildPath");

    }


    async uploadFile(filePath: string, fileContents: string | Uint8Array, usePercent: boolean = false, ensurePath: boolean = true) {
        if (this.BUSY == true) {
            return true;
        }

        if (ensurePath) {
            const pathToFile = filePath.substring(0, filePath.lastIndexOf('/'));
            await this.buildPath(pathToFile);
        }

        this.BUSY = true;
        if (usePercent)
            AppMgr.getInstance().emit(EventType.EVENT_PROGRESS, '0');

        // Convert strings to binary
        let bytes: Uint8Array | undefined = undefined;
        if (typeof fileContents == "string") {
            bytes = new Uint8Array(fileContents.length);
            for (let i = 0; i < fileContents.length; i++) {
                bytes[i] = fileContents.charCodeAt(i);
            }
        } else {
            bytes = fileContents;
        }

        //[TODO] - This should be just the length of what is available. Not just 2MB
        if ( this.PROCESSOR == 2040 && bytes.length >= 2000000) {
            alert("This file is at least 2MB, too large, not uploading");
            return;
        }


        // https://forum.micropython.org/viewtopic.php?t=10659&p=58710
        const writeFileScript = "import micropython\n" +
            "import sys\n" +
            "import time\n" +
            "blocksize = " + this.connection?.XRP_SEND_BLOCK_SIZE + "\n" +
            "micropython.kbd_intr(-1)\n" +
            "time.sleep(0.035)\n" +
            "print('started')\n" +
            "w = open('" + filePath + "','wb')\n" +

            "byte_count_to_read = " + bytes.length + "\n" +
            "read_byte_count = 0\n" +
            "read_buffer = bytearray(blocksize)\n" +
            "specialStartIndex = 0\n" +
            "specialEndIndex = blocksize \n" +
            "if byte_count_to_read > 0:\n" +
            "  while True:\n" +
            "    read_byte_count = read_byte_count + sys.stdin.buffer.readinto(read_buffer, blocksize)\n" +

            //"    if byte_count_to_read == -1:\n" +
            //"        byte_count_to_read = int(read_buffer[0:7].decode('utf-8'))\n" +
            //"        print(byte_count_to_read)\n" +
            // "        sys.stdout.write('EOF')\n" +
            //"        specialIndex = 7\n" +

            "    if read_byte_count >= byte_count_to_read:\n" +
            "        specialEndIndex = blocksize - (read_byte_count - byte_count_to_read)\n" +
            "        read_byte_count = read_byte_count - blocksize + specialEndIndex\n" +

            "    w.write(bytearray(read_buffer[0:specialEndIndex]))\n" +
            //"    specialIndex = 0\n" +
            // "    print(read_byte_count)\n" +
            // "    sys.stdout.write('EOF')\n" +
            //"    print('counts ' + str(read_byte_count) + ' of ' + str(byte_count_to_read))\n" +
            "    if read_byte_count >= byte_count_to_read:\n" +
            "        break\n" +
            //"print('upload file done')\n" +
            "w.close()\n" +

            "micropython.kbd_intr(0x03)\n";



        await this.connection?.writeUtilityCmdRaw(writeFileScript, true, 1, "started");  //we wait until we print started, otherwise we may write a binary ctl character before the micropython.kbd_intr(-1)

        // https://stackoverflow.com/a/1127966
        //var bytesLenStr = "" + bytes.length;
        //while (bytesLenStr.length < 7) {
        //    bytesLenStr = "0" + bytesLenStr;
        //}
        //await this.writeToDevice(bytesLenStr);

        if(usePercent) {
            AppMgr.getInstance().emit(EventType.EVENT_PROGRESS, '3');
        }

        const numberOfChunks = Math.ceil(bytes.length / this.connection!.XRP_SEND_BLOCK_SIZE);
        let currentPercent = 3;
        const endingPercent = 100;
        const percentStep = (endingPercent - currentPercent) / numberOfChunks;


        let bytesSent = 0;
        for (let b = 0; b < numberOfChunks; b++) {
            let writeDataCMD = bytes.slice(b * this.connection!.XRP_SEND_BLOCK_SIZE, (b + 1) * this.connection!.XRP_SEND_BLOCK_SIZE);

            bytesSent = bytesSent + writeDataCMD.length;

            if (bytesSent == bytes.length && writeDataCMD.length < this.connection!.XRP_SEND_BLOCK_SIZE) {
                const fillerArray = new Uint8Array(this.connection!.XRP_SEND_BLOCK_SIZE - writeDataCMD.length);
                for (let i = 0; i < fillerArray.length; i++) {
                    fillerArray[i] = 255;
                }

                const finalArray = new Uint8Array(writeDataCMD.length + fillerArray.length);
                finalArray.set(writeDataCMD, 0);
                finalArray.set(fillerArray, writeDataCMD.length);
                writeDataCMD = finalArray;
            }

            await this.connection?.writeToDevice(writeDataCMD);

            /*
                        if(this.WRITER != undefined){
                            // this.startReaduntil("EOF");
                            await this.WRITER.write(writeDataCMD);
                            //console.log("Sent file chunk: " + b);
                            // await this.haltUntilRead(0);
                        }else{
                            if(this.DEBUG_CONSOLE_ON) console.log("%cNot writing to device, none connected", "color: red");
                        }
            */

            currentPercent = currentPercent + percentStep;
            this.cmdLogger.debug('UploadFile current percent: ' + currentPercent);
            //if (usePercent) window.setPercent?.(currentPercent); TODO: show percentage
            if (usePercent) 
                AppMgr.getInstance().emit(EventType.EVENT_PROGRESS, currentPercent.toString());    
        }

        // await this.haltUntilRead(1);
        await this.connection?.getToNormal(3);
        this.BUSY = false;
    }

    async uploadFiles(path: string, fileHandles: FileSystemFileHandle[]) {
        if (this.BUSY == true) {
            return;
        }
        //UIkit.modal(document.getElementById("IDProgressBarParent")).show(); TODO:

        //window.setPercent?.(1, "Saving files...");
        const percent_per = 99 / fileHandles.length;
        let cur_percent = 1 + percent_per;

        for (let i = 0; i < fileHandles.length; i++) {
            //window.setPercent?.(cur_percent);
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
            cur_percent += percent_per;
            const file = await fileHandles[i].getFile();

            //const bytes = new Uint8Array(await file.arrayBuffer());
            //[TODO] Should we be doing this check? - it seems yes so that .mpy files get binary encoded.
            if (file.name.indexOf(".py") != -1 || file.name.indexOf(".txt") != -1 || file.name.indexOf(".text") != -1 || file.name.indexOf(".cfg") != -1) {
                await this.uploadFile(path + file.name, await file.text(), true);
            } else {
                await this.uploadFile(path + file.name, new Uint8Array(await file.arrayBuffer()), true);
            }
        }

        //window.resetPercentDelay?.(); TODO:
        //UIkit.modal(document.getElementById("IDProgressBarParent")).hide();  TODO:

        await this.getOnBoardFSTree();
    }

    async getFileContents(filePath: string): Promise<number[]> {
        if (this.BUSY == true) {
            return [];
        }
        this.BUSY = true;

        // Bluetooth with the newer BLE code: read over the data channel,
        // 3-6x faster than over the REPL (see BluetoothConnection.readFileFast).
        if (this.connection?.canReadFileFast()) {
            let data: Uint8Array | null = null;
            try {
                data = await this.connection.readFileFast(filePath);
            } catch (err) {
                this.cmdLogger.warn('fast file read error: ' + err);
            }
            if (data) {
                await this.connection.getToNormalFromRaw(3);
                this.BUSY = false;
                return Array.from(data);
            }
            this.cmdLogger.warn('fast file read failed, reading over the REPL: ' + filePath);
        }

        let delayTime = 0;
        //if the connection is of type bluetooth and the processor is 2040, we need to add a delay to the read operation to not overload the CPU and buffers.
        if (this.PROCESSOR === 2040 && AppMgr.getInstance().getConnectionType() === ConnectionType.BLUETOOTH) {
            delayTime = 0.1;
        }

        const cmd = "import sys\n" +
            "import time\n" +
            "chunk_size = 200\n" +
            "onboard_file = open('" + filePath + "', 'rb')\n" +
            "while True:\n" +
            "    data = onboard_file.read(chunk_size)\n" +
            "    if not data:\n" +
            "        break\n" +
            "    sys.stdout.buffer.write(data)\n" +
            "    time.sleep(" + delayTime + ")\n" +
            //"    sys.stdout.write('read more')\n" +
            "onboard_file.close()\n" +
            "sys.stdout.write('###DONE READING FILE###')\n";

        const hiddenLines = await this.connection?.writeUtilityCmdRaw(cmd, true, 1, "###DONE READING FILE###");
        let lines = hiddenLines!.join('\r\n');
        if(lines.length > 0){ 
            lines = lines.slice(2, lines[0].length - 27);  // Get rid of 'OK' and '###DONE READING FILE###'
        }

        this.BUSY = false;
        await this.connection?.getToNormal(3);
        return Array.from(new TextEncoder().encode(lines));

    }
    

    // Given a path, delete it on XRP
    async deleteFileOrDir(path: string, refreshTree: boolean = true) {
        if (path != undefined) {
            if (this.BUSY == true) {
                return;
            }
            this.BUSY = true;

            //window.setPercent?.(1, "Deleting..."); TODO:
            const cmd = "import os\n" +
                "def rm(d):  # Remove file or tree\n" +
                "   try:\n" +
                "       if os.stat(d)[0] & 0x4000:  # Dir\n" +
                "           for f in os.ilistdir(d):\n" +
                "               if f[0] not in ('.', '..'):\n" +
                "                   rm('/'.join((d, f[0])))  # File or Dir\n" +
                "           os.rmdir(d)\n" +
                "       else:  # File\n" +
                "           os.remove(d)\n" +
                "       print('rm_worked')\n" +
                "   except:\n" +
                "       print('rm_failed')\n" +
                "rm('" + path + "')\n";


            //window.setPercent?.(2); TODO:
            await this.connection?.writeUtilityCmdRaw(cmd, true, 1);
            //window.setPercent?.(55); TODO:

            // Get back into normal mode and omit the 3 lines from the normal message,
            // don't want to repeat (assumes already on a normal prompt)
            await this.connection?.getToNormal(3);
            this.BUSY = false;

            // Make sure to update the filesystem after modifying it
            if (refreshTree) {
                await this.getOnBoardFSTree();
            }
            //window.setPercent?.(100); TODO:
            //window.resetPercentDelay?.();
        }
    }
    /*** Run Program routines  ***/

    
    async updateMainFile(fileToEx: string): Promise<string> {

        if (this.BUSY == true) {
            return "";
        }
        this.BUSY = true;

        let fileToEx2 = fileToEx;
        if (fileToEx.startsWith('/')) {
            fileToEx2 = fileToEx.slice(1);
        }

        const value = "import os\n" +
            "import sys\n" +
            //"from machine import Pin\n" +
            "import time\n" +
            "FILE_PATH = '/lib/ble/isrunning'\n" +
            "doNothing = False\n" +
            "x = os.dupterm(None, 0)\n" +
            "if(x == None):\n" +
            "   import ble.blerepl\n" +
            "else:\n" +
            "   os.dupterm(x,0)\n" +
            //"button = Pin(22, Pin.IN, Pin.PULL_UP)\n" +
            //"time.sleep(0.1)\n" +
            //"if(button.value() == 0):\n" +
            //"   sys.exit()\n" +
            "try:\n" +
            "   with open(FILE_PATH, 'r+b') as file:\n" +
            "      byte = file.read(1)\n" +
            "      if byte == b'\\x01':\n" +
            "         file.seek(0)\n" +
            "         file.write(b'\\x00')\n" +
            "         doNothing = True\n" +
            //"      else:\n" +
            //"         file.seek(0)\n" +
            //"         file.write(b'\\x01')\n" +
            "   if(not doNothing):\n" +
            "       with open('" + fileToEx + "', mode='r') as exfile:\n" +
            "           code = exfile.read()\n" +
            "       execCode = compile(code, '" + fileToEx2 + "', 'exec')\n" +
            "       exec(execCode)\n" +
            //"       with open(FILE_PATH, 'r+b') as file:\n" +
            //"           file.write(b'\\x00')\n" +
            "except Exception as e:\n" +
            "   import sys\n" +
            "   sys.print_exception(e)\n" +
           // "   with open(FILE_PATH, 'r+b') as file:\n" +
           // "      file.write(b'\\x00')\n" +
            "finally:\n" +
            // Ctrl-C off for the clean-up: STOP sends Ctrl-C more than once (a
            // program with busy timers can need several), and one landing here
            // would cut resetbot short with the motors still running. The run's
            // end turns the interrupt key back on.
            "   import micropython\n" +
            "   micropython.kbd_intr(-1)\n" +
            "   import gc\n" +
            "   gc.collect()\n" +
            "   if 'XRPLib.resetbot' in sys.modules:\n" +
            "      del sys.modules['XRPLib.resetbot']\n" +
            "   import XRPLib.resetbot";

        if (this.lastRun == undefined || this.lastRun != fileToEx) {
            this.BUSY = false; // make sure we are not busy before uploading the file
            await this.uploadFile("//main.py", value, true); //no need to save the main file again if it is the same file to execute.
            this.BUSY = true; // make sure we are busy after uploading the file
        }
        this.lastRun = fileToEx;
        this.BUSY = false;

        return value;
    }

    async executeLines(lines: string) {
        if (this.BUSY == true) {
            return;
        }
        if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug("fcg: in executeLines");

        this.BUSY = true;

        const stamp = new Date().toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            second: '2-digit',
        });
        // Local marker so the shell shows which output belongs to this run.
        AppMgr.getInstance().emit(
            EventType.EVENT_SHELL,
            `\r\n---------- ${stamp} ----------\r\n`,
        );

        //when running from the IDE, let's clean up all the memory before the program runs to give maximum space to run (especially on the beta board)
        const cleanUp = "import sys\n" +
        "ble_modules = ['ble.blerepl', 'ble', 'ble.ble_uart_peripheral']\n" +
        "for module in list(sys.modules.keys()):\n" +
        "    if module not in ble_modules and 'XRPLib' not in module:\n" +
        "        del sys.modules[module]\n" +
        "essential_vars = ['ble_modules', 'gc', 'sys', 'rp2' , 'essential_vars', 'FILE_PATH']\n" +
        "all_vars = dir()\n" +
        "for var in all_vars:\n" +
        "    if var not in essential_vars and not var.startswith('__'):\n" +
        "        exec(f'del {var}')\n" +
        "import gc\n" +
        "gc.collect()\n";
        //"print(gc.mem_free())\n"; 

        lines = cleanUp + lines;

        await this.connection?.goCommand(lines);
        this.BUSY = false;
        if (this.DEBUG_CONSOLE_ON) this.cmdLogger.debug("fcg: out of executeLines");

        // Make sure to update the filesystem as there is a small chance that the program saved something like a log file.
        setTimeout(() => {
            this.getOnBoardFSTree().then(() => {
                // File system tree updated after execution
                AppMgr.getInstance().emit(EventType.EVENT_PROGRAM_EXECUTED, '');
            });
        });
    }

    /**
     * stopProgram - stop program execution on the XRP because they pushed the STOP button
     */
    isWaitingForReconnect(): boolean {
        return this.connection?.isWaitingForReconnect() ?? false;
    }

    stopProgram() {
        if (this.connection) {
            this.connection.prepareForStop();
            this.connection.getToREPL();
            this.BUSY = false;
        }
    }

    /**
     * getXRP
     * @returns the XRP drive name
     */
    getXRPDrive(): string {
        return (this.PROCESSOR! === 2350) ? "RP2350" : "RPI-RP2";
    }
   
    getFirmwareFilename(): string {
        if (this.PROCESSOR === 2350) return 'firmware2350.uf2';
        if (this.is_NanoXRP) return 'firmware2040nanoxrp.uf2';
        return 'firmware2040.uf2';
    }

    isNanoXRP(): boolean {
        return this.is_NanoXRP;
    }

     /**
     * getXRP
     * @returns the XRP type
     */
     getXRPType(): string {
        if (this.PROCESSOR! === 2350) return "V1";
        return this.is_NanoXRP ? "nano" : "beta";
    }

}
