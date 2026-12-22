'use client';

import { useRef, useState } from 'react';
import styles from '../atlas/atlas.module.css';
import flow from './connections.module.css';

export default function CopyLink({ url }: { url: string }) {
  const [notice, setNotice] = useState('');
  const input = useRef<HTMLInputElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Link copied. Paste it into a private message.');
    } catch {
      input.current?.focus();
      input.current?.select();
      setNotice('The link is selected. Copy it to share it yourself.');
    }
  }

  return <>
    <div className={flow.copyRow}>
      <input ref={input} aria-label="Private invite link" value={url} readOnly />
      <button type="button" className={styles.secondary} onClick={copy}>Copy link</button>
    </div>
    {notice && <p className={flow.small} role="status">{notice}</p>}
  </>;
}
