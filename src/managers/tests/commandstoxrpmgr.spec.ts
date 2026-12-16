import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CommandToXRPMgr } from '@managers/commandstoxrpmgr';
import type Connection from '@connections/connection';

Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    })),
});

/**
 * Builds a fake connection with only the members the file read path touches.
 */
function fakeConnection(overrides: Record<string, unknown> = {}): Connection {
    return {
        canReadFileFast: vi.fn().mockReturnValue(false),
        readFileFast: vi.fn().mockResolvedValue(null),
        getToNormalFromRaw: vi.fn().mockResolvedValue(undefined),
        getToNormal: vi.fn().mockResolvedValue(undefined),
        writeUtilityCmdRaw: vi.fn().mockResolvedValue([]),
        isWaitingForReconnect: vi.fn().mockReturnValue(false),
        ...overrides,
    } as unknown as Connection;
}

describe('CommandToXRPMgr Bluetooth file reads and reconnect state', () => {
    let mgr: CommandToXRPMgr;

    beforeEach(() => {
        mgr = CommandToXRPMgr.getInstance();
        mgr.BUSY = false;
    });

    it('reads over the fast data channel when the connection supports it', async () => {
        const conn = fakeConnection({
            canReadFileFast: vi.fn().mockReturnValue(true),
            readFileFast: vi.fn().mockResolvedValue(new Uint8Array([104, 105])),
        });
        mgr.setConnection(conn);

        const data = await mgr.getFileContents('lib/a.py');

        expect(data).toEqual([104, 105]);
        expect(conn.readFileFast).toHaveBeenCalledWith('lib/a.py');
        expect(conn.writeUtilityCmdRaw).not.toHaveBeenCalled();
        expect(conn.getToNormalFromRaw).toHaveBeenCalled();
        expect(mgr.BUSY).toBe(false);
    });

    it('falls back to the REPL when the fast read fails', async () => {
        const conn = fakeConnection({
            canReadFileFast: vi.fn().mockReturnValue(true),
            readFileFast: vi.fn().mockRejectedValue(new Error('link dropped')),
            writeUtilityCmdRaw: vi.fn().mockResolvedValue(['OKhello###DONE READING FILE###']),
        });
        mgr.setConnection(conn);

        await mgr.getFileContents('lib/a.py');

        expect(conn.writeUtilityCmdRaw).toHaveBeenCalled();
        expect(mgr.BUSY).toBe(false);
    });

    it('returns nothing while another command is busy', async () => {
        const conn = fakeConnection();
        mgr.setConnection(conn);
        mgr.BUSY = true;

        expect(await mgr.getFileContents('x')).toEqual([]);
        expect(conn.readFileFast).not.toHaveBeenCalled();
    });

    it('reports whether the connection waits for a STOP reconnect', () => {
        mgr.setConnection(fakeConnection({ isWaitingForReconnect: vi.fn().mockReturnValue(true) }));
        expect(mgr.isWaitingForReconnect()).toBe(true);
        mgr.setConnection(fakeConnection());
        expect(mgr.isWaitingForReconnect()).toBe(false);
    });
});
