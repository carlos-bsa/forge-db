import {useMemo} from 'react';
import {type ChangelogEntry, parseChangelog} from '@/utils/changelog';
import {versionLinks} from '@/data/changelog';
// The app's own CHANGELOG, built in: ForgeDB's releases repository is private, so the app
// can't read it from GitHub, and What's New is about the version that is running anyway.
// eslint-disable-next-line no-restricted-imports -- CHANGELOG.md is at the repo root, outside '@/'
import changelogMarkdown from '../../../../CHANGELOG.md?raw';

interface UseChangelogResult {
    entries: ChangelogEntry[];
    isLoading: boolean;
    error: string | null;
}

export function useChangelog(enabled = true): UseChangelogResult {
    const entries = useMemo(
        () => (enabled ? parseChangelog(changelogMarkdown, versionLinks) : []),
        [enabled],
    );
    return {entries, isLoading: false, error: null};
}
