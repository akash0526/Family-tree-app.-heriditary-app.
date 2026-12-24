'use client';

import Link from 'next/link';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <head>
        <title>Error · Family Atlas</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{`
          * { box-sizing: border-box; }
          body { margin: 0; font: 16px/1.5 system-ui, sans-serif; background: #f6f7f1; color: #222d25; display: flex; min-height: 100vh; align-items: center; justify-content: center; padding: 1rem; }
          .container { text-align: center; max-width: 400px; }
          h1 { margin-bottom: 1rem; font-size: 1.5rem; }
          p { color: #526057; margin-bottom: 1.5rem; }
          button, a { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; border: 1px solid transparent; border-radius: 9px; padding: 8px 13px; font-size: .9rem; font-weight: 650; line-height: 1.35; cursor: pointer; text-decoration: none; }
          .primary { background: #265944; color: white; border-color: #265944; }
          .primary:hover { background: #174433; }
          .secondary { background: white; border-color: #d8dfd4; color: #222d25; }
          .secondary:hover { background: #e8f0e7; }
        `}</style>
      </head>
      <body>
        <div className="container">
          <h1>Application Error</h1>
          <p>
            Something unexpected happened. Nothing has been reported to us automatically —
            refreshing is safe, and if it keeps happening please contact us with the reference
            below.
          </p>
          <button onClick={reset} className="primary">Refresh Page</button>
          {error.digest ? (
            <p style={{ marginTop: '1rem', fontSize: '0.8rem', color: '#526057' }}>
              Reference: <code>{error.digest}</code>
            </p>
          ) : null}
          <p style={{ marginTop: '1rem', fontSize: '0.875rem', color: '#526057' }}>
            Or <Link href="/" className="secondary">go back to the atlas</Link>
          </p>
        </div>
      </body>
    </html>
  );
}