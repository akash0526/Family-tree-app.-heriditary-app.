import { signIn } from './actions';
import { socialProviders } from '../../lib/auth/settings';
import type { SocialProvider } from '../../lib/auth/settings';
import styles from '../atlas/atlas.module.css';
import account from './account.module.css';

export default function ProviderButtons({ providers, invitation }: { providers: SocialProvider[]; invitation?: string }) {
  return <form action={signIn} className={account.actions}>
    {invitation && <input type="hidden" name="invitation" value={invitation} />}
    {providers.map((provider) => <button key={provider} type="submit" className={styles.secondary} name="provider" value={provider}>
      Continue with {socialProviders[provider]}
    </button>)}
  </form>;
}
