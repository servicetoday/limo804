'use client';

export default function PrintReceipt() {
  return <button className="gold-button" type="button" onClick={() => window.print()}>Print / save receipt</button>;
}
