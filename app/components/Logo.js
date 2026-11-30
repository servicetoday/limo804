import Link from 'next/link';
import styles from './Logo.module.css';

export default function Logo() {
  return <Link href="/" className={`logo ${styles.mark}`} aria-label="LIMO804 home"><img src="/images/limo804-logo.svg" width="304" height="88" alt="" className={styles.wordmark} /></Link>;
}
