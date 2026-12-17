import type {SavedConnection} from '@/contexts/DatabaseContext';

/**
 * A `forgedb://open?...` link, as `plugins::deep_link::OpenConnectionRequest`
 * sends it (camelCase). ForgeSites' "ForgeDB" button makes these for a site's
 * database; the backend accepts only MySQL on this computer.
 */
export interface OpenConnectionRequest {
    name: string;
    driver: string;
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
}

/** Emitted by the backend when a `forgedb://open?...` link arrives. */
export const OPEN_CONNECTION_EVENT = 'forgedb://open-connection';

/** The saved connection that already points at this database, if any. */
export function findMatchingConnection(
    connections: SavedConnection[],
    req: OpenConnectionRequest,
): SavedConnection | undefined {
    const sameHost = (h?: string) => {
        const local = (v?: string) => v === '127.0.0.1' || v === 'localhost' || v === '::1';
        return h === req.host || (local(h) && local(req.host));
    };
    return connections.find((c) => {
        const p = c.params;
        const dbs = Array.isArray(p.database) ? p.database : [p.database];
        return (
            p.driver === req.driver &&
            sameHost(p.host) &&
            (p.port ?? 3306) === req.port &&
            (p.username ?? '') === req.username &&
            !p.ssh_enabled &&
            dbs.includes(req.database)
        );
    });
}
