import React from 'react';
import type { CompanyProfile, Proposal, ProposalBlock } from '../../services/api/agent';

// A proposal in the Leadsndeals template. Printed as a table whose header (logo) and footer (address) repeat on every
// A4 page, so sections can flow freely across pages; on screen it is one long sheet.

const rupees = (n: number) => `${n < 0 ? '− ' : ''}${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}`;
const Y = '#f5b324'; // template yellow
const DARK = '#111a16'; // table header
const MUTED = '#3b5b7a';

/** **bold** → <strong> */
const rich = (text: string) => text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
  part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <React.Fragment key={i}>{part}</React.Fragment>);

const keep: React.CSSProperties = { breakInside: 'avoid', pageBreakInside: 'avoid' };

const Heading: React.FC<{ children: React.ReactNode; badge?: string }> = ({ children, badge }) => (
  <h2 style={{ fontSize: 17, fontWeight: 700, margin: '24px 0 12px', display: 'flex', alignItems: 'center', gap: 10, breakAfter: 'avoid' }}>
    <span style={{ borderBottom: `3px solid ${Y}`, paddingBottom: 5 }}>{children}</span>
    {badge && <span style={{ background: Y, borderRadius: 999, fontSize: 9, fontWeight: 800, padding: '3px 10px', letterSpacing: 0.4 }}>{badge.toUpperCase()}</span>}
  </h2>
);
const Bullets: React.FC<{ items: { label?: string; text: string }[]; numbered?: boolean }> = ({ items, numbered }) => {
  const Tag = numbered ? 'ol' : 'ul';
  return (
    <Tag style={{ margin: '0 0 0 20px', padding: 0, lineHeight: 1.7 }}>
      {items.map((b, i) => <li key={i} style={{ marginBottom: 3 }}>{b.label && <strong>{b.label} – </strong>}{rich(b.text)}</li>)}
    </Tag>
  );
};
const th: React.CSSProperties = { textAlign: 'left', padding: '9px 12px', fontWeight: 700 };
const td: React.CSSProperties = { padding: '9px 12px', verticalAlign: 'top' };
const box: React.CSSProperties = { border: '1px solid #e3e7ec', borderTop: `3px solid ${Y}`, borderRadius: 4, padding: '12px 14px', ...keep };

const Block: React.FC<{ b: ProposalBlock }> = ({ b }) => {
  switch (b.type) {
    case 'paragraph':
      return <div>{b.title && <Heading>{b.title}</Heading>}{b.text.split('\n\n').map((p, i) => <p key={i} style={{ margin: '0 0 10px', lineHeight: 1.65 }}>{rich(p)}</p>)}</div>;
    case 'bullets':
      return <div><Heading badge={b.badge}>{b.title}</Heading><Bullets items={b.items} numbered={b.numbered} /></div>;
    case 'cards':
      return (
        <div>
          <Heading badge={b.badge}>{b.title}</Heading>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
            {b.cards.map((c, i) => (
              <div key={i} style={box}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>{c.icon && <span style={{ marginRight: 6 }}>{c.icon}</span>}{c.title}</div>
                <Bullets items={c.items.map((t) => ({ text: t }))} />
                {c.example && <div style={{ background: '#f4f6f9', borderRadius: 4, padding: '8px 10px', marginTop: 8, fontSize: 11.5, whiteSpace: 'pre-line', color: '#334' }}>{rich(c.example)}</div>}
              </div>
            ))}
          </div>
        </div>
      );
    case 'specs':
      return (
        <div>
          <Heading>{b.title}</Heading>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
            {b.items.map((s, i) => (
              <div key={i} style={box}>
                <div style={{ fontSize: 11, color: '#4a5563' }}>{s.label}</div>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 3 }}>{s.value}</div>
                {s.note && <div style={{ fontSize: 10.5, color: '#4a5563', marginTop: 3 }}>{s.note}</div>}
              </div>
            ))}
          </div>
          {b.note && <p style={{ fontSize: 11.5, color: MUTED, marginTop: 10 }}>{rich(b.note)}</p>}
        </div>
      );
    case 'table':
      return (
        <div>
          <Heading>{b.title}</Heading>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead><tr style={{ background: DARK, color: '#fff' }}>{b.columns.map((c, i) => <th key={i} style={th}>{c}</th>)}</tr></thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i} style={{ background: i === b.highlightRow ? '#fff4d6' : 'transparent', borderBottom: '1px solid #e3e7ec', ...keep }}>
                  {b.columns.map((_c, j) => <td key={j} style={{ ...td, fontWeight: i === b.highlightRow || j === 0 ? 600 : 400 }}>{rich(r[j] ?? '')}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {b.note && <p style={{ fontSize: 11.5, color: MUTED, marginTop: 8 }}>{rich(b.note)}</p>}
        </div>
      );
    case 'steps':
      return (
        <div style={keep}>
          <Heading>{b.title}</Heading>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', gap: 8 }}>
            {b.steps.map((s, i) => (
              <React.Fragment key={i}>
                <div style={{ flex: '1 1 140px', border: '1px solid #e3e7ec', borderLeft: `4px solid ${Y}`, borderRadius: 4, padding: '9px 11px', fontSize: 12 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: MUTED, marginBottom: 2 }}>STEP {i + 1}</div>{rich(s)}
                </div>
                {i < b.steps.length - 1 && <div style={{ alignSelf: 'center', color: Y, fontWeight: 800 }}>→</div>}
              </React.Fragment>
            ))}
          </div>
          {b.caption && <p style={{ fontSize: 11.5, color: MUTED, fontStyle: 'italic', marginTop: 8 }}>{rich(b.caption)}</p>}
        </div>
      );
    case 'checklist':
      return (
        <div>
          <Heading>{b.title}</Heading>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, lineHeight: 1.75 }}>
            {b.items.map((t, i) => <li key={i}><span style={{ display: 'inline-block', width: 12, height: 12, border: '1.5px solid #555', borderRadius: 2, marginRight: 8, verticalAlign: '-1px' }} />{rich(t)}</li>)}
          </ul>
          {b.note && <p style={{ fontSize: 11.5, color: MUTED, marginTop: 8 }}>{rich(b.note)}</p>}
        </div>
      );
    case 'quote':
      return (
        <div style={keep}>
          <Heading>{b.title}</Heading>
          <div style={{ background: '#f4f6f9', borderLeft: `4px solid ${Y}`, padding: '12px 16px', fontStyle: 'italic', whiteSpace: 'pre-line', lineHeight: 1.6 }}>{rich(b.text)}</div>
          {b.caption && <p style={{ fontSize: 11.5, color: MUTED, marginTop: 6 }}>{rich(b.caption)}</p>}
        </div>
      );
    case 'chips':
      return (
        <div>
          <Heading>{b.title}</Heading>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {b.items.map((c, i) => <span key={i} style={{ border: `1px solid ${Y}`, background: '#fff8e6', borderRadius: 999, padding: '3px 12px', fontSize: 12, fontWeight: 600 }}>{c}</span>)}
          </div>
          {b.note && <p style={{ fontSize: 11.5, color: MUTED, marginTop: 8 }}>{rich(b.note)}</p>}
        </div>
      );
    case 'callout': {
      const tone = b.tone === 'offer' ? { bg: '#fff4d6', bar: Y } : b.tone === 'warning' ? { bg: '#fdecec', bar: '#c0392b' } : { bg: '#f4f6f9', bar: '#3b4a5c' };
      return <div style={{ background: tone.bg, borderLeft: `4px solid ${tone.bar}`, padding: '12px 16px', margin: '16px 0', lineHeight: 1.6, ...keep }}>{rich(b.text)}</div>;
    }
    default:
      return null;
  }
};

const Money: React.FC<{ head: string[]; rows: { cells: React.ReactNode[]; amount: React.ReactNode; bold?: boolean; total?: boolean; discount?: boolean }[] }> = ({ head, rows }) => (
  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
    <thead><tr style={{ background: DARK, color: '#fff' }}>{head.map((h, i) => <th key={i} style={{ ...th, textAlign: i === head.length - 1 ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
    <tbody>
      {rows.map((r, i) => (
        <tr key={i} style={{ background: r.total ? Y : r.bold ? '#f4f6f9' : 'transparent', borderBottom: '1px solid #e3e7ec', color: r.discount ? '#1e8449' : undefined, ...keep }}>
          {r.cells.map((c, j) => <td key={j} style={{ ...td, fontWeight: r.bold || r.total ? 700 : 400 }}>{c}</td>)}
          <td style={{ ...td, textAlign: 'right', fontWeight: r.bold || r.total ? 700 : 400, whiteSpace: 'nowrap' }}>{r.amount}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

/** One section of the sheet body, padded like the page */
const Row: React.FC<{ children: React.ReactNode; top?: boolean; bottom?: boolean }> = ({ children, top, bottom }) => (
  <tr><td style={{ padding: `${top ? 18 : 0}px 18mm ${bottom ? 24 : 0}px` }}>{children}</td></tr>
);

const ProposalDocument: React.FC<{ proposal: Proposal; profile: CompanyProfile }> = ({ proposal, profile }) => {
  const p = proposal.data;
  const t = proposal.totals;
  const hasType = p.commercials.some((c) => c.items.some((it) => it.type));
  // Older proposals (before blocks) as blocks
  const legacy: ProposalBlock[] = [
    ...(p.benefits?.length ? [{ type: 'bullets' as const, title: p.benefitsTitle || 'This plan will enable you to', items: p.benefits.map((x) => ({ text: x })) }] : []),
    ...(p.specs?.length ? [{ type: 'specs' as const, title: p.specsTitle || 'Specifications', items: p.specs, note: p.specsNote }] : []),
    ...(p.included?.length ? [{ type: 'cards' as const, title: "What's Included", cards: p.included }] : []),
    ...(p.support ? [{ type: 'bullets' as const, title: p.support.title, badge: p.support.badge, items: p.support.items.map((x) => ({ text: x })) }] : []),
    ...(p.highlight ? [{ type: 'callout' as const, text: p.highlight }] : []),
  ];

  return (
    <div className="proposal-doc" style={{ display: 'flex', justifyContent: 'center' }}>
      <table className="proposal-sheet" style={{ width: '210mm', background: '#fff', color: '#1f2933', borderCollapse: 'collapse', fontFamily: '"Noto Sans","Segoe UI",Arial,sans-serif', fontSize: 13 }}>
        <thead>
          <tr><td style={{ padding: '10mm 18mm 0' }}>
            <div style={{ textAlign: 'center', borderBottom: `2.5px solid ${Y}`, paddingBottom: 10 }}>
              {profile.logo ? <img src={profile.logo} alt={profile.companyName} style={{ height: 62, objectFit: 'contain', display: 'block', margin: '0 auto' }} /> : <div style={{ fontSize: 26, fontWeight: 800 }}>{profile.companyName}</div>}
            </div>
          </td></tr>
        </thead>
        <tfoot>
          <tr><td style={{ padding: '0 18mm 8mm' }}>
            <div style={{ borderTop: `2.5px solid ${Y}`, textAlign: 'center', fontSize: 10, lineHeight: 1.6, paddingTop: 8, color: '#4a5563' }}>
              <div style={{ fontWeight: 700, color: '#111' }}>{profile.companyName}</div>
              {profile.address && <div>{profile.address}</div>}
              <div>{[profile.phone, profile.email, profile.website].filter(Boolean).join('  |  ')}</div>
              {profile.brands && <div style={{ fontWeight: 700, color: '#111' }}>Our brands: {profile.brands}</div>}
            </div>
          </td></tr>
        </tfoot>
        <tbody>
          {/* One row per section: Chrome breaks pages between rows (a single row spanning many pages
              with a repeating header AND footer crashed its print preview) */}
          <Row top>
            {/* Letter */}
            <div style={{ textAlign: 'right' }}><strong>Date:</strong> {p.date}</div>
            <div style={{ marginTop: 16 }}>To,<br /><strong>{p.toName}</strong>{p.toLines.map((l, i) => <div key={i}>{rich(l)}</div>)}</div>
            <p style={{ margin: '14px 0 10px', fontWeight: 700 }}>Subject: {p.subject}</p>
            <p style={{ margin: '0 0 10px' }}>{p.salutation}</p>
            {p.intro.map((para, i) => <p key={i} style={{ margin: '0 0 10px', lineHeight: 1.65 }}>{rich(para)}</p>)}
            {p.objective && <p style={{ margin: '4px 0 0' }}><strong>Objective:</strong> {rich(p.objective)}</p>}
          </Row>

          {[...legacy, ...(p.blocks ?? [])].map((b, i) => <Row key={`b${i}`}><Block b={b} /></Row>)}

          {/* Commercials */}
          {p.commercials.map((c, i) => (
            <Row key={`c${i}`}>
              {i === 0 && <Heading>Commercials</Heading>}
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontWeight: 700, margin: '8px 0', breakAfter: 'avoid' }}>{i + 1}. {c.title}</div>
                <Money head={hasType ? ['Item', 'Billing', 'Amount (₹)'] : ['Item', 'Amount (₹)']} rows={[
                  ...c.items.map((it) => ({
                    cells: [
                      <>{it.label}{it.sub && <div style={{ fontSize: 10.5, color: MUTED }}>{rich(it.sub)}</div>}</>,
                      ...(hasType ? [<span style={{ fontSize: 11.5 }}>{it.type ?? ''}</span>] : []),
                    ],
                    amount: it.amountText ? <span style={{ fontSize: 11.5 }}>{it.amountText}</span> : <>{it.was != null && <span style={{ textDecoration: 'line-through', color: '#8a94a3', marginRight: 6 }}>{rupees(it.was)}</span>}{rupees(it.amount)}{it.unit ? ` ${it.unit}` : ''}</>,
                    discount: it.amount < 0,
                  })),
                  ...(c.totalLabel && c.total != null ? [{ cells: [c.totalLabel, ...(hasType ? [''] : [])], amount: rupees(c.total), bold: true }] : []),
                ]} />
              </div>
            </Row>
          ))}

          <Row>
            <Heading>{p.summaryTitle || 'Total Investment Summary'}</Heading>
            <Money head={['Description', 'Amount (₹)']} rows={[
              ...p.summary.map((s) => ({ cells: [s.label], amount: rupees(s.amount), discount: s.amount < 0 })),
              { cells: ['Sub-total'], amount: rupees(t.subtotal), bold: true },
              { cells: [`GST @ ${p.gstPercent}%`], amount: rupees(t.gst) },
              { cells: [p.totalLabel], amount: rupees(t.total), total: true },
            ]} />
            {p.summaryNote && <p style={{ fontSize: 11.5, color: MUTED, marginTop: 8 }}>{rich(p.summaryNote)}</p>}
          </Row>

          {/* Payment + bank */}
          <Row>
            <div style={keep}>
              {p.milestones.length > 0 && (
                <>
                  <Heading>Payment Terms &amp; Details</Heading>
                  <Money head={['Milestone', 'Amount (₹)']} rows={p.milestones.map((m) => ({
                    cells: [<><strong>{m.label}</strong>{m.sub && <div style={{ fontSize: 10.5, color: MUTED, fontWeight: 400 }}>{rich(m.sub)}</div>}</>],
                    amount: rupees(m.amount), bold: true,
                  }))} />
                </>
              )}
              <div style={{ fontWeight: 700, margin: '18px 0 8px' }}>Bank Details</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead><tr style={{ background: DARK, color: '#fff' }}><th colSpan={2} style={th}>Bank Account for Payments</th></tr></thead>
                <tbody>
                  {([["A/c Holder's Name", profile.bank.holder], ['Bank Name', profile.bank.bankName], ['A/c No.', profile.bank.accountNo], ['IFS Code', profile.bank.ifsc], ['Branch', profile.bank.branch]] as const)
                    .filter(([, v]) => v).map(([k, v]) => (
                      <tr key={k} style={{ borderBottom: '1px solid #e3e7ec' }}><td style={{ ...td, width: '40%' }}>{k}</td><td style={{ ...td, fontWeight: 700 }}>{v}</td></tr>
                    ))}
                </tbody>
              </table>
              {profile.paymentNote && <p style={{ fontSize: 11.5, color: MUTED, marginTop: 10 }}>{profile.paymentNote}</p>}
            </div>
          </Row>

          <Row>
            {p.terms.length > 0 && <><Heading>Terms &amp; Conditions</Heading><Bullets items={p.terms.map((x) => ({ text: x }))} /></>}
            {p.validity && <p style={{ fontSize: 12, marginTop: 10 }}><strong>Validity:</strong> {rich(p.validity)}</p>}
          </Row>

          <Row bottom>
            {/* Closing + signature */}
            <div style={keep}>
              <p style={{ lineHeight: 1.65, marginTop: 18 }}>{rich(p.closing)}</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, marginTop: 10 }}>
                <div>
                  Thanking you,<br />Sincerely,
                  {profile.signature && <img src={profile.signature} alt="Signature" style={{ display: 'block', height: 92, objectFit: 'contain', margin: '4px 0' }} />}
                  <div style={{ fontWeight: 700 }}>{profile.signatory.name}</div>
                  <div style={{ color: MUTED }}>{profile.signatory.designation}</div>
                  <div style={{ color: MUTED }}>{profile.companyName}</div>
                </div>
                <div style={{ border: '1px dashed #c8ced6', borderRadius: 6, padding: '14px 16px' }}>
                  <strong>Accepted by:</strong> {p.acceptedBy || p.toName}
                  <div style={{ borderBottom: '1.5px solid #111', height: 46 }} />
                  <div style={{ fontSize: 11.5, color: MUTED, marginTop: 6 }}>Name &amp; Designation</div>
                  <div style={{ borderBottom: '1.5px solid #111', height: 46 }} />
                  <div style={{ fontSize: 11.5, color: MUTED, marginTop: 6 }}>Signature, Seal &amp; Date</div>
                </div>
              </div>
            </div>
          </Row>
        </tbody>
      </table>
    </div>
  );
};

export default ProposalDocument;
