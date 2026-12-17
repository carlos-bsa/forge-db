import {act, render} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {OpenConnectionLink} from '@/components/OpenConnectionLink';

const mocks = vi.hoisted(() => ({
    client: {call: vi.fn()},
    db: {
        loadConnections: vi.fn(),
        connect: vi.fn(),
        isConnectionOpen: vi.fn(() => false),
        switchConnection: vi.fn(),
    },
    platform: {
        negotiation: {environment: 'tauri'},
        currentWindowLabel: vi.fn(() => 'main'),
        subscribeRouteEvent: vi.fn(),
    },
    consume: vi.fn(),
    showAlert: vi.fn(),
    navigate: vi.fn(),
}));
vi.mock('@/hooks/useTabularisClient', () => ({useTabularisClient: () => mocks.client}));
vi.mock('@/hooks/useDatabase', () => ({useDatabase: () => mocks.db}));
vi.mock('@/hooks/usePlatformCapabilities', () => ({usePlatformCapabilities: () => mocks.platform}));
vi.mock('@/hooks/useDeepLinkInstall', () => ({consumePendingOpenConnection: mocks.consume}));
vi.mock('@/hooks/useAlert', () => ({useAlert: () => ({showAlert: mocks.showAlert})}));
vi.mock('react-i18next', () => ({useTranslation: () => ({t: (k: string) => k})}));
vi.mock('react-router-dom', () => ({useNavigate: () => mocks.navigate}));

const req = {
    name: 'acme',
    driver: 'mysql',
    host: '127.0.0.1',
    port: 3306,
    username: 'forgesites',
    password: 'pw',
    database: 'acme',
};

async function settle() {
    await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
    });
}

describe('OpenConnectionLink', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.platform.subscribeRouteEvent.mockResolvedValue(() => {});
        mocks.consume.mockResolvedValue(null);
        mocks.db.connect.mockResolvedValue(undefined);
        mocks.platform.currentWindowLabel.mockReturnValue('main');
    });

    it('saves a new connection on a cold start, connects and shows it', async () => {
        mocks.consume.mockResolvedValueOnce(req);
        mocks.client.call.mockImplementation(async (cmd: string) =>
            cmd === 'get_connections' ? [] : {id: 'new-id', name: 'acme', params: {}},
        );
        render(<OpenConnectionLink />);
        await settle();
        expect(mocks.client.call).toHaveBeenCalledWith('save_connection', {
            name: 'acme',
            params: {
                driver: 'mysql',
                host: '127.0.0.1',
                port: 3306,
                username: 'forgesites',
                password: 'pw',
                database: 'acme',
            },
        });
        expect(mocks.db.connect).toHaveBeenCalledWith('new-id');
        expect(mocks.navigate).toHaveBeenCalledWith(expect.stringContaining('new-id'));
    });

    it('reuses a saved connection and refreshes its password when connecting fails', async () => {
        const existing = {
            id: 'old-id',
            name: 'Acme local',
            params: {
                driver: 'mysql',
                host: 'localhost',
                port: 3306,
                username: 'forgesites',
                database: 'acme',
            },
        };
        mocks.client.call.mockImplementation(async (cmd: string) =>
            cmd === 'get_connections' ? [existing] : existing,
        );
        mocks.db.connect.mockRejectedValueOnce(new Error('Access denied'));
        render(<OpenConnectionLink />);
        await settle();
        const handler = mocks.platform.subscribeRouteEvent.mock.calls[0][1];
        await act(async () => handler(req));
        await settle();
        expect(mocks.client.call).not.toHaveBeenCalledWith('save_connection', expect.anything());
        expect(mocks.client.call).toHaveBeenCalledWith(
            'update_connection',
            expect.objectContaining({
                id: 'old-id',
                params: expect.objectContaining({password: 'pw'}),
            }),
        );
        expect(mocks.db.connect).toHaveBeenCalledTimes(2);
        expect(mocks.navigate).toHaveBeenCalledWith(expect.stringContaining('old-id'));
    });

    it('does nothing outside the main window', async () => {
        mocks.platform.currentWindowLabel.mockReturnValue('editor-2');
        render(<OpenConnectionLink />);
        await settle();
        expect(mocks.platform.subscribeRouteEvent).not.toHaveBeenCalled();
        expect(mocks.consume).not.toHaveBeenCalled();
    });
});
