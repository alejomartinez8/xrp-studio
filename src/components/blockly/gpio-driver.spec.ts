import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as En from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { beforeAll, describe, expect, it } from 'vitest';
import enBlockly from '@utils/i18n/locales/en/blockly.json';
import esBlockly from '@utils/i18n/locales/es/blockly.json';
import toolbox from '../../../public/drivers/gpio/blocks.json';

const GPIO_BLOCKS: string = '../../../public/drivers/gpio/blocks.js';

/**
 * The GPIO driver (`public/drivers/gpio`) is loaded at run time from the robot's plugin list, so
 * its block definitions are imported here the same way and checked against the locales.
 */
describe('GPIO driver blocks', () => {
    beforeAll(async () => {
        Blockly.setLocale({
            ...(En as unknown as Record<string, string>),
            ...enBlockly.msg,
        });
        await import(/* @vite-ignore */ GPIO_BLOCKS);
    });

    it('lists both blocks in its toolbox file', () => {
        expect(toolbox.map((b) => b.type)).toEqual(['gpio_set_value', 'gpio_get_value']);
    });

    it('takes the block text from the locale', () => {
        const ws = new Blockly.Workspace();
        const block = ws.newBlock('gpio_set_value');
        expect(block.getInput('VALUE')).not.toBeNull();
        expect(block.tooltip).toBe(enBlockly.msg.GPIO_SET_VALUE_TOOLTIP);
        ws.dispose();
    });

    it('has the same keys in English and Spanish', () => {
        for (const key of Object.keys(enBlockly.msg).filter((k) => k.startsWith('GPIO_'))) {
            expect(Object.keys(esBlockly.msg)).toContain(key);
        }
    });

    it('generates Python for the pin as output and as input', () => {
        const ws = new Blockly.Workspace();
        const set = ws.newBlock('gpio_set_value');
        set.setFieldValue('12', 'PIN');
        const get = ws.newBlock('gpio_get_value');
        get.setFieldValue('13', 'PIN');
        const code = pythonGenerator.workspaceToCode(ws);
        expect(code).toContain('gpio_12_out = Pin(12, Pin.OUT)');
        expect(code).toContain('gpio_13_in = Pin(13, Pin.IN, Pin.PULL_UP)');
        ws.dispose();
    });
});
