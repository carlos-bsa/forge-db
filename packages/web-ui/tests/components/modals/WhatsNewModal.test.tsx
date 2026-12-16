import {fireEvent, render, screen} from '@testing-library/react';
import {openUrl} from '@tauri-apps/plugin-opener';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {WhatsNewModal} from '@/components/modals/WhatsNewModal';
import type {TabularisClient} from '@/api/client';
import {uiStateStore} from '@/utils/uiStateStore';

vi.mock('@/hooks/useTabularisClient', () => import('../../support/tauriBackedHooks'));
vi.mock('@/hooks/usePlatformCapabilities', () => import('../../support/tauriBackedHooks'));
const entry = {
    version: '0.23.0',
    date: '2026-09-10',
    url: 'https://github.com/TabularisDB/tabularis/releases/tag/v0.23.0',
    features: ['Save **SQL files**'],
    bugFixes: ['Keep typed characters'],
    breakingChanges: ['Review connection settings'],
};

const renderModal = (props = {}) => {
    const onClose = vi.fn();
    const view = render(
        <WhatsNewModal isOpen onClose={onClose} entries={[entry]} isLoading={false} {...props} />,
    );
    return {onClose, ...view};
};

const uiStateCall = vi.fn();
let detachUiState: () => void = () => {};

describe('WhatsNewModal', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        uiStateStore.reset();
        uiStateCall.mockReset();
        uiStateCall.mockImplementation(async (command: string) =>
            command === 'get_ui_state' ? {} : undefined,
        );
        detachUiState = uiStateStore.attach({
            call: uiStateCall,
            subscribe: vi.fn(async () => () => {}),
        } as unknown as TabularisClient);
    });
    afterEach(() => {
        detachUiState();
        vi.restoreAllMocks();
    });

    it('shows every changelog section and no sponsorship invitation', () => {
        renderModal();
        expect(screen.queryByText('whatsNew.supportDescription')).not.toBeInTheDocument();
        expect(
            screen.queryByRole('link', {name: 'whatsNew.supportAction'}),
        ).not.toBeInTheDocument();
        expect(screen.getByText('SQL files').tagName).toBe('STRONG');
        expect(screen.getByText('Keep typed characters')).toBeInTheDocument();
        expect(screen.getByText('Review connection settings')).toBeInTheDocument();
    });

    it('can be dismissed without sponsoring', () => {
        const {onClose} = renderModal();
        fireEvent.click(screen.getByRole('button', {name: 'whatsNew.dismiss'}));
        expect(onClose).toHaveBeenCalledOnce();
        expect(openUrl).not.toHaveBeenCalled();
    });

    it('supports the accessible close button and Escape', () => {
        const {onClose} = renderModal();
        fireEvent.click(screen.getByRole('button', {name: 'common.close'}));
        expect(onClose).toHaveBeenCalledOnce();
        fireEvent.keyDown(document, {key: 'Escape'});
        expect(onClose).toHaveBeenCalledTimes(2);
    });

    it('does not render when closed', () => {
        renderModal({isOpen: false});
        expect(screen.queryByRole('button', {name: 'whatsNew.dismiss'})).not.toBeInTheDocument();
    });
});
