import {describe, it, expect, vi, beforeEach} from 'vitest';
import {render, screen, fireEvent} from '@testing-library/react';
import {InfoTab} from '@/components/settings/InfoTab';
import type {Settings} from '@/contexts/SettingsContext';

const translations: Record<string, string> = {
    'settings.autoCheckUpdates': 'Check for updates automatically',
    'update.managedByPackageManager': 'Updates managed by {{source}}',
    'update.managedByPackageManagerDesc': 'Use your package manager to update ForgeDB.',
    'update.serverManagedTitle': 'Server-managed updates',
    'update.serverManagedDesc':
        'A browser cannot replace the ForgeDB server binary. Ask the server administrator to follow the upgrade guide.',
    'update.serverVersion': 'Server version',
    'update.serverBuild': 'Server build',
    'update.openServerUpgradeGuide': 'Open server upgrade guide',
};

vi.mock('lucide-react', () => ({
    Github: () => null,
    CheckCircle2: () => null,
    Circle: () => null,
    Heart: () => null,
    Info: () => null,
    Code2: () => null,
    Library: () => null,
    Download: () => null,
    Loader2: () => null,
    ExternalLink: () => null,
    Activity: () => null,
    Sparkles: () => null,
    Share2: () => null,
    AlertTriangle: () => null,
    ArrowUpCircle: () => null,
    RefreshCw: () => null,
}));

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, values?: Record<string, unknown>) =>
            (translations[key] ?? key).replace('{{source}}', String(values?.source ?? '')),
    }),
}));

const openExternalUrl = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/usePlatformCapabilities', () => ({
    usePlatformCapabilities: () => ({openExternalUrl}),
}));

vi.mock('@/hooks/useTheme', () => ({
    useTheme: vi.fn(() => ({
        currentTheme: {id: 'tabularis-dark', colors: {}},
    })),
}));

vi.mock('@/hooks/useChangelog', () => ({
    useChangelog: vi.fn(() => ({
        entries: [],
        isLoading: false,
        error: null,
    })),
}));

vi.mock('@/hooks/useSecondaryWindows', () => ({
    useSecondaryWindows: () => ({openTaskManager: vi.fn()}),
}));

// Not under test here; avoid pulling in their own icon/markdown dependencies.
vi.mock('@/components/modals/WhatsNewModal', () => ({
    WhatsNewModal: () => null,
}));
vi.mock('@/components/modals/OpenSourceLibrariesModal', () => ({
    OpenSourceLibrariesModal: () => null,
}));

const mockUseSettings = vi.fn();
vi.mock('@/hooks/useSettings', () => ({
    useSettings: (...args: unknown[]) => mockUseSettings(...args),
}));

const mockUseUpdate = vi.fn();
vi.mock('@/hooks/useUpdate', () => ({
    useUpdate: (...args: unknown[]) => mockUseUpdate(...args),
}));

interface RenderInfoTabOptions {
    installationSource?: string | null;
    updateSetting?: (...args: unknown[]) => void;
    updaterMode?: 'native' | 'server-managed';
}

function renderInfoTab({
    installationSource = null,
    updateSetting = vi.fn(),
    updaterMode = 'native',
}: RenderInfoTabOptions) {
    mockUseSettings.mockReturnValue({
        settings: {} as Settings,
        updateSetting,
    });
    mockUseUpdate.mockReturnValue({
        checkForUpdates: vi.fn(),
        isChecking: false,
        updateInfo: null,
        error: null,
        isUpToDate: false,
        installationSource,
        updaterMode,
        serverInfo:
            updaterMode === 'server-managed'
                ? {
                      version: '1.4.2',
                      build: {
                          target: 'linux-x86_64',
                          profile: 'release',
                          commit: 'abc1234',
                      },
                  }
                : null,
    });
    return render(<InfoTab />);
}

describe('InfoTab', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('offers no release channel: every install updates from the releases', () => {
        renderInfoTab({installationSource: null});
        expect(screen.getByText('Check for updates automatically')).toBeInTheDocument();
        expect(screen.queryByRole('button', {name: 'Nightly'})).not.toBeInTheDocument();
        expect(screen.queryByText('settings.releaseChannel')).not.toBeInTheDocument();
    });

    it('hides the update settings for managed installs', () => {
        renderInfoTab({installationSource: 'aur'});
        expect(screen.queryByText('Check for updates automatically')).not.toBeInTheDocument();
    });

    it('shows the custom package manager name', () => {
        renderInfoTab({installationSource: 'Solus'});
        expect(screen.getByText('Updates managed by Solus')).toBeInTheDocument();
    });

    it('shows server build details and upgrade guidance in web mode', () => {
        renderInfoTab({updaterMode: 'server-managed'});

        expect(screen.getByText('Server-managed updates')).toBeInTheDocument();
        expect(screen.getByText('v1.4.2')).toBeInTheDocument();
        expect(screen.getByText('linux-x86_64 · release · abc1234')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', {name: 'Open server upgrade guide'}));
        expect(openExternalUrl).toHaveBeenCalledWith(
            'https://github.com/TabularisDB/tabularis/blob/main/docs/web/WEB_MODE_UPGRADES.md',
        );
        expect(screen.queryByText('Release channel')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', {name: 'settings.checkNow'})).not.toBeInTheDocument();
    });
});
