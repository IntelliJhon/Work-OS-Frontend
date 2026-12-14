import React from 'react';
import type { CompanyProfile, Proposal } from '../../services/api/agent';

// Up to 3 decimals so per-message rates (e.g. 0.915) print exactly
const rupees = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

// A proposal in the Leadsndeals template: A4 pages with the logo header and address footer, rendered for preview
// and printed to PDF (the page's print styles show only this document).

const Y = '#f5b324'; // template yellow
const DARK = '#111a16'; // table header

/** **bold** → <strong> */
const rich = (text: string) => text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
  part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <React.Fragment key={i}>{part}</React.Fragment>);

const Heading: React.FC<{ children: React.ReactNode; badge?: string }> = ({ children, badge }) => (
  <h2 style={{ fontSize: 17, fontWeight: 700, margin: '22px 0 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
    <span style={{ borderBottom: `3px solid ${Y}`, paddingBottom: 5 }}>{children}</span>
    {badge && <span style={{ background: Y, borderRadius: 999, fontSize: 9, fontWeight: 800, padding: '3px 10px', letterSpacing: 0.4 }}>{badge.toUpperCase()}</span>}
  </h2>
);
const Bullets: React.FC<{ items: string[] }> = ({ items }) => (
  <ul style={{ margin: '0 0 0 18px', padding: 0, lineHeight: 1.75 }}>{items.map((b, i) => <li key={i}>{rich(b)}</li>)}</ul>
);
const Table: React.FC<{ head: [string, string]; rows: { label: React.ReactNode; amount: string; bold?: boolean; total?: boolean }[] }> = ({ head, rows }) => (
  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
    <thead><tr style={{ background: DARK, color: '#fff' }}><th style={{ textAlign: 'left', padding: '9px 12px' }}>{head[0]}</th><th style={{ textAlign: 'right', padding: '9px 12px' }}>{head[1]}</th></tr></thead>
    <tbody>
      {rows.map((r, i) => (
        <tr key={i} style={{ background: r.total ? Y : r.bold ? '#f4f6f9' : 'transparent', borderBottom: '1px solid #e3e7ec' }}>
          <td style={{ padding: '10px 12px', fontWeight: r.bold || r.total ? 700 : 400 }}>{r.label}</td>
          <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: r.bold || r.total ? 700 : 400, whiteSpace: 'nowrap' }}>{r.amount}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

const Page: React.FC<{ profile: CompanyProfile; children: React.ReactNode }> = ({ profile, children }) => (
  <section className="proposal-page" style={{ width: '210mm', minHeight: '297mm', background: '#fff', color: '#1f2933', padding: '12mm 18mm 0', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', fontFamily: '"Noto Sans","Segoe UI",Arial,sans-serif', fontSize: 13 }}>
    <header style={{ textAlign: 'center', borderBottom: `2.5px solid ${Y}`, paddingBottom: 10 }}>
      {profile.logo
        ? <img src={profile.logo} alt={profile.companyName} style={{ height: 62, objectFit: 'contain' }} />
        : <div style={{ fontSize: 26, fontWeight: 800 }}>{profile.companyName}</div>}
    </header>
    <div style={{ flex: 1, paddingTop: 18 }}>{children}</div>
    <footer style={{ borderTop: `2.5px solid ${Y}`, textAlign: 'center', fontSize: 10, lineHeight: 1.6, padding: '8px 0 10mm', color: '#4a5563' }}>
      <div style={{ fontWeight: 700, color: '#111' }}>{profile.companyName}</div>
      {profile.address && <div>{profile.address}</div>}
      <div>{[profile.phone, profile.email, profile.website].filter(Boolean).join('  |  ')}</div>
      {profile.brands && <div style={{ fontWeight: 700, color: '#111' }}>Our brands: {profile.brands}</div>}
    </footer>
  </section>
);

const ProposalDocument: React.FC<{ proposal: Proposal; profile: CompanyProfile }> = ({ proposal, profile }) => {
  const p = proposal.data;
  const t = proposal.totals;
  const box = { border: '1px solid #e3e7ec', borderTop: `3px solid ${Y}`, borderRadius: 4, padding: '12px 14px' } as const;
  return (
    <div className="proposal-doc" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 }}>
      {/* 1: letter, benefits, specifications */}
      <Page profile={profile}>
        <div style={{ textAlign: 'right' }}><strong>Date:</strong> {p.date}</div>
        <div style={{ marginTop: 18 }}>To,<br /><strong>{p.toName}</strong>{p.toLines.map((l, i) => <div key={i}>{l}</div>)}</div>
        <p style={{ margin: '14px 0 10px', fontWeight: 700 }}>Subject: {p.subject}</p>
        <p style={{ margin: '0 0 10px' }}>{p.salutation}</p>
        {p.intro.map((para, i) => <p key={i} style={{ margin: '0 0 10px', lineHeight: 1.65 }}>{rich(para)}</p>)}
        {p.benefits.length > 0 && <><Heading>{p.benefitsTitle}</Heading><Bullets items={p.benefits} /></>}
        {p.specs.length > 0 && (
          <>
            <Heading>{p.specsTitle}</Heading>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
              {p.specs.map((s, i) => (
                <div key={i} style={box}>
                  <div style={{ fontSize: 11, color: '#4a5563' }}>{s.label}</div>
                  <div style={{ fontWeight: 700, fontSize: 14, marginTop: 3 }}>{s.value}</div>
                  {s.note && <div style={{ fontSize: 10.5, color: '#4a5563', marginTop: 3 }}>{s.note}</div>}
                </div>
              ))}
            </div>
            {p.specsNote && <p style={{ fontSize: 11.5, color: '#3b5b7a', marginTop: 10 }}>{p.specsNote}</p>}
          </>
        )}
      </Page>

      {/* 2: included, support, highlight, terms */}
      {(p.included.length > 0 || p.support || p.highlight || p.terms.length > 0) && (
        <Page profile={profile}>
          {p.included.length > 0 && (
            <>
              <Heading>What&apos;s Included</Heading>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
                {p.included.map((c, i) => (
                  <div key={i} style={box}>
                    <div style={{ fontWeight: 700, marginBottom: 6 }}>{c.title}</div>
                    <Bullets items={c.items} />
                  </div>
                ))}
              </div>
            </>
          )}
          {p.support && <><Heading badge={p.support.badge}>{p.support.title}</Heading><Bullets items={p.support.items} /></>}
          {p.highlight && (
            <div style={{ background: '#f4f6f9', borderLeft: `4px solid #3b4a5c`, padding: '12px 16px', marginTop: 16, lineHeight: 1.6 }}>{rich(p.highlight)}</div>
          )}
          {p.terms.length > 0 && <><Heading>Terms &amp; Conditions</Heading><Bullets items={p.terms} /></>}
        </Page>
      )}

      {/* 3: commercials and the investment summary */}
      <Page profile={profile}>
        {p.commercials.length > 0 && <Heading>Commercials</Heading>}
        {p.commercials.map((c, i) => (
          <div key={i} style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 700, margin: '8px 0 8px' }}>{i + 1}. {c.title}</div>
            <Table head={['Item', 'Amount (₹)']} rows={[
              ...c.items.map((it) => ({
                label: <>{it.label}{it.sub && <div style={{ fontSize: 10.5, color: '#3b5b7a' }}>{it.sub}</div>}</>,
                amount: `${rupees(it.amount)}${it.unit ? ` ${it.unit}` : ''}`,
              })),
              ...(c.totalLabel && c.total != null ? [{ label: c.totalLabel, amount: rupees(c.total), bold: true }] : []),
            ]} />
          </div>
        ))}
        <Heading>Total Investment Summary</Heading>
        <Table head={['Description', 'Amount (₹)']} rows={[
          ...p.summary.map((s) => ({ label: s.label, amount: rupees(s.amount) })),
          { label: 'Sub-total', amount: rupees(t.subtotal), bold: true },
          { label: `GST @ ${p.gstPercent}%`, amount: rupees(t.gst) },
          { label: p.totalLabel, amount: rupees(t.total), total: true },
        ]} />
      </Page>

      {/* 4: payment, bank details, signature, acceptance */}
      <Page profile={profile}>
        {p.milestones.length > 0 && (
          <>
            <Heading>Payment Terms &amp; Details</Heading>
            <Table head={['Milestone', 'Amount (₹)']} rows={p.milestones.map((m) => ({
              label: <><strong>{m.label}</strong>{m.sub && <div style={{ fontSize: 10.5, color: '#3b5b7a', fontWeight: 400 }}>{m.sub}</div>}</>,
              amount: rupees(m.amount), bold: true,
            }))} />
          </>
        )}
        <div style={{ fontWeight: 700, margin: '18px 0 8px' }}>Bank Details</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
          <thead><tr style={{ background: DARK, color: '#fff' }}><th colSpan={2} style={{ textAlign: 'left', padding: '9px 12px' }}>Bank Account for Payments</th></tr></thead>
          <tbody>
            {([["A/c Holder's Name", profile.bank.holder], ['Bank Name', profile.bank.bankName], ['A/c No.', profile.bank.accountNo], ['IFS Code', profile.bank.ifsc], ['Branch', profile.bank.branch]] as const)
              .filter(([, v]) => v).map(([k, v]) => (
                <tr key={k} style={{ borderBottom: '1px solid #e3e7ec' }}>
                  <td style={{ padding: '10px 12px', width: '40%' }}>{k}</td>
                  <td style={{ padding: '10px 12px', fontWeight: 700 }}>{v}</td>
                </tr>
              ))}
          </tbody>
        </table>
        {profile.paymentNote && <p style={{ fontSize: 11.5, color: '#3b5b7a', marginTop: 10 }}>{profile.paymentNote}</p>}
        <p style={{ lineHeight: 1.65 }}>{rich(p.closing)}</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, marginTop: 10 }}>
          <div>
            Thanking you,<br />Sincerely,
            {profile.signature && <img src={profile.signature} alt="Signature" style={{ display: 'block', height: 92, objectFit: 'contain', margin: '4px 0' }} />}
            <div style={{ fontWeight: 700 }}>{profile.signatory.name}</div>
            <div style={{ color: '#3b5b7a' }}>{profile.signatory.designation}</div>
            <div style={{ color: '#3b5b7a' }}>{profile.companyName}</div>
          </div>
          <div style={{ border: '1px dashed #c8ced6', borderRadius: 6, padding: '14px 16px' }}>
            <strong>Accepted by:</strong> {p.acceptedBy || p.toName}
            <div style={{ borderBottom: '1.5px solid #111', height: 46 }} />
            <div style={{ fontSize: 11.5, color: '#3b5b7a', marginTop: 6 }}>Name &amp; Designation</div>
            <div style={{ borderBottom: '1.5px solid #111', height: 46 }} />
            <div style={{ fontSize: 11.5, color: '#3b5b7a', marginTop: 6 }}>Signature &amp; Date</div>
          </div>
        </div>
      </Page>
    </div>
  );
};

export default ProposalDocument;
