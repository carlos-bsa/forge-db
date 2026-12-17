import {describe, expect, it} from 'vitest';
import {findMatchingConnection, type OpenConnectionRequest} from '@/utils/openConnectionLink';
import type {SavedConnection} from '@/contexts/DatabaseContext';

const req: OpenConnectionRequest = {
    name: 'acme',
    driver: 'mysql',
    host: '127.0.0.1',
    port: 3306,
    username: 'forgesites',
    password: 'secret',
    database: 'acme',
};

const conn = (id: string, params: Partial<SavedConnection['params']>): SavedConnection => ({
    id,
    name: id,
    params: {
        driver: 'mysql',
        host: '127.0.0.1',
        port: 3306,
        username: 'forgesites',
        database: 'acme',
        ...params,
    },
});

describe('findMatchingConnection', () => {
    it('reuses a saved connection to the same database', () => {
        const list = [conn('other', {database: 'beta'}), conn('same', {host: 'localhost'})];
        expect(findMatchingConnection(list, req)?.id).toBe('same');
    });

    it('matches a connection that lists several databases', () => {
        expect(findMatchingConnection([conn('multi', {database: ['x', 'acme']})], req)?.id).toBe(
            'multi',
        );
    });

    it('ignores another port, user, driver or a tunnel', () => {
        const list = [
            conn('port', {port: 3104}),
            conn('user', {username: 'root'}),
            conn('driver', {driver: 'postgres'}),
            conn('ssh', {ssh_enabled: true}),
        ];
        expect(findMatchingConnection(list, req)).toBeUndefined();
    });
});
