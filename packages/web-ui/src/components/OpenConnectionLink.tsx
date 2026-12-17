import {useCallback, useEffect, useRef} from 'react';
import {useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {useDatabase} from '@/hooks/useDatabase';
import {useAlert} from '@/hooks/useAlert';
import {useTabularisClient} from '@/hooks/useTabularisClient';
import {usePlatformCapabilities} from '@/hooks/usePlatformCapabilities';
import {consumePendingOpenConnection} from '@/hooks/useDeepLinkInstall';
import {buildEditorRoute} from '@/routing';
import {toErrorMessage} from '@/utils/errors';
import {
    findMatchingConnection,
    OPEN_CONNECTION_EVENT,
    type OpenConnectionRequest,
} from '@/utils/openConnectionLink';

/**
 * Headless: opens the connection a `forgedb://open?...` link asks for. Reuses a
 * saved connection to the same database (its password is refreshed if
 * connecting fails, e.g. after ForgeSites' password was changed), otherwise
 * saves a new one, then connects and shows it. Main window only.
 */
export function OpenConnectionLink() {
    const client = useTabularisClient();
    const platform = usePlatformCapabilities();
    const nativeHandoffs = platform.negotiation.environment === 'tauri';
    const {loadConnections, connect, isConnectionOpen, switchConnection} = useDatabase();
    const {showAlert} = useAlert();
    const {t} = useTranslation();
    const navigate = useNavigate();

    // The handler reads the latest state without re-subscribing.
    const latest = useRef({loadConnections, connect, isConnectionOpen, switchConnection});
    useEffect(() => {
        latest.current = {loadConnections, connect, isConnectionOpen, switchConnection};
    });

    const open = useCallback(
        async (req: OpenConnectionRequest) => {
            const db = latest.current;
            const params = {
                driver: req.driver,
                host: req.host,
                port: req.port,
                username: req.username,
                password: req.password,
                database: req.database,
            };
            const saved = (await client.call('get_connections', undefined)) ?? [];
            let conn = findMatchingConnection(saved, req);
            if (conn && db.isConnectionOpen(conn.id)) {
                db.switchConnection(conn.id);
                navigate(buildEditorRoute(conn.id));
                return;
            }
            const existing = conn;
            if (!conn) {
                conn = await client.call('save_connection', {name: req.name, params});
                await db.loadConnections();
            }
            try {
                await db.connect(conn.id);
            } catch (first) {
                if (!existing) throw first;
                await client.call('update_connection', {
                    id: existing.id,
                    name: existing.name,
                    params: {...existing.params, password: req.password},
                    detectJsonInTextColumns: existing.detect_json_in_text_columns ? true : null,
                    environment: existing.environment ?? null,
                });
                await db.loadConnections();
                await db.connect(existing.id);
            }
            navigate(buildEditorRoute(conn.id));
        },
        [client, navigate],
    );

    const handle = useCallback(
        (req: OpenConnectionRequest) => {
            open(req).catch((e) => {
                showAlert(
                    `${t('connections.failConnect', {name: req.name})}\n\nError: ${toErrorMessage(e)}`,
                    {kind: 'error'},
                );
            });
        },
        [open, showAlert, t],
    );

    useEffect(() => {
        if (!nativeHandoffs || platform.currentWindowLabel() !== 'main') return;
        let cleanup: (() => void) | null = null;
        let mounted = true;

        platform
            .subscribeRouteEvent<OpenConnectionRequest>(OPEN_CONNECTION_EVENT, (req) => {
                if (!mounted) return;
                // The backend stashes the request too; take it so it isn't
                // opened a second time below.
                consumePendingOpenConnection().catch(() => {});
                handle(req);
            })
            .then((unlisten) => {
                if (mounted) cleanup = unlisten;
                else unlisten();
            })
            .catch((err) => console.warn(`Failed to subscribe to ${OPEN_CONNECTION_EVENT}:`, err));

        // Cold start: ForgeDB was launched by the link, before this listener.
        consumePendingOpenConnection()
            .then((req) => {
                if (mounted && req) handle(req);
            })
            .catch((err) => console.warn('consume_pending_open_connection failed:', err));

        return () => {
            mounted = false;
            cleanup?.();
        };
    }, [nativeHandoffs, platform, handle]);

    return null;
}
