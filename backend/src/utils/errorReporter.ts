import { request as httpsRequest } from 'node:https';
import { request as httpRequest } from 'node:http';
import { env } from '../config/env';

interface ErrorReport {
  time: string;
  level: 'error';
  msg: string;
  requestId?: string | string[];
  method?: string;
  url?: string;
  name?: string;
  message?: string;
  stack?: string;
  webhook?: boolean;
}

/**
 * Structured error reporting.
 *
 * Emits a single JSON line per unhandled error (greppable/aggregatable, no
 * bodies or secrets). When `ERROR_WEBHOOK_URL` is configured, the payload is
 * additionally POSTed fire-and-forget to an external error tracker/notifier
 * (e.g. a Slack/Grafana OnCall webhook); failures to notify are swallowed so
 * error reporting can never take down the request itself.
 */
export const reportError = (report: Omit<ErrorReport, 'time' | 'level' | 'msg'>): void => {
  const payload: ErrorReport = {
    time: new Date().toISOString(),
    level: 'error',
    msg: 'unhandled',
    ...report,
  };

  if (process.env.NODE_ENV !== 'test') {
    console.error(JSON.stringify(payload));
  }

  const webhook = env.ERROR_WEBHOOK_URL;
  if (!webhook || process.env.NODE_ENV === 'test') {
    return;
  }

  const body = JSON.stringify({ text: JSON.stringify(payload) });
  const send = (url: URL) => {
    const transport = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const req = transport(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        res.resume();
      },
    );
    req.on('error', () => {
      /* fire-and-forget — never let the notifier break the request */
    });
    req.write(body);
    req.end();
  };

  try {
    const url = new URL(webhook);
    payload.webhook = true;
    send(url);
  } catch {
    /* invalid URL — log-only mode */
  }
};