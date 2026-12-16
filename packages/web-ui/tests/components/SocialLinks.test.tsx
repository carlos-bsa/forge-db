import {describe, it, expect, vi, beforeEach} from 'vitest';
import {render, screen, fireEvent} from '@testing-library/react';
import {SocialLinks} from '@/components/SocialLinks';
import {SOCIAL_LINKS} from '@/config/socialLinks';
import {LINKS} from '@/config/links';

const openUrl = vi.fn();
vi.mock('@/hooks/usePlatformCapabilities', () => ({
    usePlatformCapabilities: () => ({
        openExternalUrl: (url: string) => openUrl(url),
    }),
}));

describe('SOCIAL_LINKS', () => {
    it('links only to ForgeDB on GitHub', () => {
        expect(SOCIAL_LINKS.map((l) => [l.label, l.href])).toEqual([['GitHub', LINKS.GITHUB]]);
        expect(LINKS.GITHUB).toBe('https://github.com/carlos-bsa/forge-db');
    });
});

describe('SocialLinks', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders one accessible button per social network', () => {
        render(<SocialLinks />);
        for (const {label} of SOCIAL_LINKS) {
            expect(screen.getByRole('button', {name: label})).toBeInTheDocument();
        }
    });

    it('hides labels by default and shows them when requested', () => {
        const {rerender} = render(<SocialLinks />);
        expect(screen.queryByText('GitHub')).not.toBeInTheDocument();
        rerender(<SocialLinks showLabels />);
        expect(screen.getByText('GitHub')).toBeInTheDocument();
    });

    it('omits networks listed in the exclude prop', () => {
        render(<SocialLinks exclude={['GitHub']} />);
        expect(screen.queryByRole('button', {name: 'GitHub'})).not.toBeInTheDocument();
    });

    it('opens the matching URL externally when a button is clicked', () => {
        render(<SocialLinks />);
        fireEvent.click(screen.getByRole('button', {name: 'GitHub'}));
        expect(openUrl).toHaveBeenCalledWith(LINKS.GITHUB);
    });
});
