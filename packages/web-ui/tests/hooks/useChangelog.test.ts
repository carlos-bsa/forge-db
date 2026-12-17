import {renderHook} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {useChangelog} from '@/hooks/useChangelog';
import {APP_VERSION} from '@/version';

afterEach(() => vi.unstubAllGlobals());

it('reads the built-in changelog only when requested, without the network', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const {result, rerender} = renderHook(({enabled}) => useChangelog(enabled), {
        initialProps: {enabled: false},
    });
    expect(result.current.entries).toEqual([]);
    rerender({enabled: true});
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    // The release workflow takes its notes from the version's section, so it must lead.
    expect(result.current.entries[0]?.version).toBe(APP_VERSION);
    expect(fetchMock).not.toHaveBeenCalled();
});
