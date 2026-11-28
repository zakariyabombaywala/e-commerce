// Legal page templates. These are a solid starting point, NOT legal advice —
// have a lawyer review them before launch and replace every value in src/config/site.js.
import { Link } from 'react-router'
import { AlertTriangle } from 'lucide-react'
import { Breadcrumbs } from '../../components/ui'
import { site } from '../../config/site'
import { usePageTitle } from '../../hooks/useAsync'
import { slugify } from '../../lib/utils'

function LegalPage({ title, intro, sections }) {
  usePageTitle(title)
  return (
    <>
      <section className="border-b border-line bg-sand/60">
        <div className="container-x py-12 md:py-16">
          <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: title }]} />
          <h1 className="h-display mt-4 text-4xl md:text-5xl">{title}</h1>
          <p className="mt-3 text-sm text-muted">Last updated: {site.lastUpdated}</p>
        </div>
      </section>
      <div className="container-x grid grid-cols-1 gap-12 py-14 lg:grid-cols-12">
        <aside className="hidden lg:col-span-3 lg:block">
          <nav className="sticky top-28">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted">On this page</p>
            <ol className="space-y-2 border-l border-line text-sm">
              {sections.map(([t]) => (
                <li key={t}>
                  <a href={`#${slugify(t)}`} className="-ml-px block border-l border-transparent pl-4 text-ink-soft hover:border-ink hover:text-ink">
                    {t}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>
        <article className="prose-legal max-w-3xl lg:col-span-9">
          <div className="mb-8 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 [&>p]:m-0 [&>p]:text-amber-900">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <p>Template content — review with a qualified lawyer and update company details before going live.</p>
          </div>
          {intro && <p className="text-lg">{intro}</p>}
          {sections.map(([t, body]) => (
            <section key={t} id={slugify(t)} className="scroll-mt-28">
              <h2>{t}</h2>
              {body}
            </section>
          ))}
        </article>
      </div>
    </>
  )
}

const Contact = () => (
  <p>
    {site.legalName}
    <br />
    {site.address}
    <br />
    Email: <a href={`mailto:${site.email}`}>{site.email}</a> · Phone: {site.phone}
  </p>
)

export function PrivacyPolicy() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={`This Privacy Policy explains how ${site.legalName} ("${site.name}", "we", "us") collects, uses, shares and protects your personal data when you visit our website or buy from us. It is written to comply with India's Digital Personal Data Protection Act, 2023, the Information Technology Act, 2000 and related rules, and — for international customers — the EU/UK GDPR and applicable US state privacy laws.`}
      sections={[
        ['Information we collect', <>
          <ul>
            <li><strong>Account & contact data:</strong> name, email, phone number, password (stored hashed), date of birth if provided.</li>
            <li><strong>Order data:</strong> shipping and billing addresses, items purchased, GSTIN (if provided), order history and returns.</li>
            <li><strong>Payment data:</strong> processed directly by our payment partners (Razorpay, Stripe). We receive only a token, payment status and limited details such as card brand and last 4 digits. We never store full card numbers, CVV or UPI PINs.</li>
            <li><strong>Device & usage data:</strong> IP address, browser type, pages viewed, and referral source, collected via cookies and similar technologies (see our <Link to="/cookie-policy">Cookie Policy</Link>).</li>
            <li><strong>Communications:</strong> messages you send to customer support, reviews and survey responses.</li>
          </ul>
        </>],
        ['How we use your information', <ul>
          <li>To process and deliver your orders, handle returns, refunds and exchanges.</li>
          <li>To create and manage your account and provide customer support.</li>
          <li>To send transactional messages (order confirmations, shipping updates) by email, SMS or WhatsApp.</li>
          <li>To send marketing communications — only with your consent, and you can opt out at any time.</li>
          <li>To prevent fraud, secure our services and comply with legal, tax and accounting obligations.</li>
          <li>To improve our website, products and personalise your shopping experience.</li>
        </ul>],
        ['Legal basis & consent', <p>We process personal data on the basis of your consent, to perform our contract with you (fulfilling orders), to comply with legal obligations, and for our legitimate interests such as fraud prevention. Where we rely on consent, you may withdraw it at any time without affecting prior processing.</p>],
        ['Sharing your information', <>
          <p>We do not sell your personal data. We share it only with service providers who help us run the store, under contracts requiring them to protect it:</p>
          <ul>
            <li>Payment gateways (Razorpay, Stripe) to process payments.</li>
            <li>Logistics partners (e.g. Delhivery, Blue Dart, DHL) to deliver orders.</li>
            <li>Cloud hosting, email/SMS providers and analytics tools.</li>
            <li>Government or law-enforcement authorities when required by law.</li>
          </ul>
        </>],
        ['International transfers', <p>Your data may be processed on servers outside your country. When we transfer data internationally we use appropriate safeguards such as standard contractual clauses and only transfer to jurisdictions permitted under applicable law.</p>],
        ['Data retention', <p>We keep account data while your account is active. Order and invoice records are retained for at least 8 years as required by Indian tax laws. Marketing data is deleted when you unsubscribe or withdraw consent. Other data is deleted or anonymised when no longer needed.</p>],
        ['Your rights', <>
          <p>Depending on where you live, you have the right to access, correct, update, or erase your personal data; to withdraw consent; to object to or restrict processing; to data portability; and to nominate another person to exercise your rights in case of death or incapacity (DPDP Act). California residents may request to know and delete data and opt out of "sale/sharing" (we do not sell data).</p>
          <p>To exercise these rights email <a href={`mailto:${site.email}`}>{site.email}</a> or use <Link to="/account/profile">Account → Profile</Link>. We respond within 30 days.</p>
        </>],
        ['Security', <p>We use HTTPS encryption, hashed passwords, access controls and PCI-DSS compliant payment partners. No system is 100% secure, but we take reasonable measures to protect your data and will notify you and authorities of any breach as required by law.</p>],
        ['Children', <p>Our store is not directed at children under 18. We do not knowingly collect data from children without verifiable parental consent.</p>],
        ['Grievance Officer', <>
          <p>In accordance with the IT Act, 2000 and the Consumer Protection (E-Commerce) Rules, 2020, our Grievance Officer is:</p>
          <p><strong>{site.grievanceOfficer.name}</strong><br />Email: <a href={`mailto:${site.grievanceOfficer.email}`}>{site.grievanceOfficer.email}</a><br />{site.address}</p>
          <p>We acknowledge complaints within 48 hours and resolve them within 30 days.</p>
        </>],
        ['Changes & contact', <><p>We may update this policy from time to time. Material changes will be notified on this page or by email.</p><Contact /></>],
      ]}
    />
  )
}

export function Terms() {
  return (
    <LegalPage
      title="Terms & Conditions"
      intro={`These Terms govern your use of the ${site.name} website and any purchase you make from ${site.legalName}. By using the site or placing an order, you agree to these Terms.`}
      sections={[
        ['Eligibility & accounts', <p>You must be at least 18 years old, or use the site under the supervision of a parent or guardian. You are responsible for keeping your account credentials confidential and for all activity under your account.</p>],
        ['Products & pricing', <>
          <ul>
            <li>We try to display products, colours and sizes accurately; actual colours may vary slightly by screen.</li>
            <li>Prices in INR are inclusive of GST. International prices are in USD and may exclude local duties and taxes, which are shown at checkout where applicable.</li>
            <li>We may change prices at any time, but changes will not affect orders already confirmed.</li>
            <li>In case of an obvious pricing error we may cancel the order and refund any amount paid in full.</li>
          </ul>
        </>],
        ['Orders & acceptance', <p>An order is an offer to purchase. A contract is formed when we dispatch the goods and send you a shipping confirmation. We may refuse or cancel orders for reasons including stock unavailability, payment issues, suspected fraud, or errors in product or pricing information.</p>],
        ['Payment', <p>Payments are processed securely by third-party gateways (Razorpay in India, Stripe internationally). By paying you also agree to the gateway's terms. Cash on Delivery is available on eligible orders within India and may carry a handling fee. We may verify your identity before accepting high-value or COD orders.</p>],
        ['Shipping & delivery', <p>Delivery timelines are estimates. Risk passes to you upon delivery. See our <Link to="/shipping-policy">Shipping Policy</Link> for details.</p>],
        ['Returns, refunds & cancellations', <p>Returns and refunds are governed by our <Link to="/refund-policy">Return & Refund Policy</Link>, which forms part of these Terms.</p>],
        ['Intellectual property', <p>All content on this site — including logos, designs, text, graphics and photos — is owned by or licensed to {site.legalName} and protected by copyright and trademark laws. You may not reproduce or use it without written permission.</p>],
        ['Acceptable use', <ul>
          <li>Do not use the site for unlawful purposes or to resell products commercially without consent.</li>
          <li>Do not attempt to gain unauthorised access, scrape data, or disrupt the site.</li>
          <li>Reviews you post must be honest and must not be offensive or infringe others' rights.</li>
        </ul>],
        ['Limitation of liability', <p>To the maximum extent permitted by law, our total liability for any claim relating to a product is limited to the amount you paid for that product. We are not liable for indirect or consequential losses. Nothing in these Terms limits rights you have under the Consumer Protection Act, 2019 or other mandatory consumer law.</p>],
        ['Governing law & disputes', <p>These Terms are governed by the laws of India. Courts at Mumbai, Maharashtra shall have exclusive jurisdiction, subject to any mandatory consumer protection rights in your country of residence. We encourage you to contact our Grievance Officer first to resolve any concern.</p>],
        ['Contact', <Contact />],
      ]}
    />
  )
}

export function RefundPolicy() {
  return (
    <LegalPage
      title="Return & Refund Policy"
      intro="We want you to love what you buy. If something isn't right, here's how returns, exchanges and refunds work."
      sections={[
        ['Return window', <p>You can return or exchange most items within <strong>15 days of delivery</strong>. Items must be unworn, unwashed, undamaged and returned with all original tags and packaging.</p>],
        ['Non-returnable items', <ul>
          <li>Innerwear, swimwear, socks and face masks (for hygiene reasons).</li>
          <li>Items marked "Final sale" on the product page.</li>
          <li>Personalised or altered items.</li>
          <li>Gift cards.</li>
        </ul>],
        ['How to start a return', <ul>
          <li>Go to <Link to="/account/orders">My Account → Orders</Link>, select the order and click "Return / exchange".</li>
          <li>Within India, we arrange a free reverse pickup from your address in 2–4 business days.</li>
          <li>International customers will receive a prepaid return label (a return shipping fee may be deducted from the refund).</li>
        </ul>],
        ['Refunds', <>
          <p>Once your return passes a quality check (usually within 48 hours of receipt), we initiate the refund:</p>
          <ul>
            <li><strong>Prepaid orders (UPI, card, net banking, wallet):</strong> refunded to the original payment method in 5–7 business days.</li>
            <li><strong>Cash on Delivery:</strong> refunded to your bank account (via NEFT/UPI) or as store credit, at your choice.</li>
            <li>Original shipping and COD fees are non-refundable unless the item was defective or incorrect.</li>
          </ul>
        </>],
        ['Exchanges', <p>Size or colour exchanges are free, subject to availability. If the replacement is unavailable, we will issue a full refund.</p>],
        ['Damaged or incorrect items', <p>If you receive a damaged, defective or wrong item, contact us within 48 hours of delivery with photos. We will arrange a free replacement or full refund, including shipping charges.</p>],
        ['Order cancellations', <p>You can cancel an order free of charge any time before it ships. Once shipped, please refuse delivery or raise a return after delivery. Refunds for cancelled prepaid orders are processed within 2–3 business days.</p>],
        ['Contact', <Contact />],
      ]}
    />
  )
}

export function ShippingPolicy() {
  return (
    <LegalPage
      title="Shipping Policy"
      intro="We ship across India and to 50+ countries worldwide. Here's what to expect."
      sections={[
        ['Processing time', <p>Orders are processed within 24–48 hours (Monday to Saturday, excluding public holidays). You will receive an email/SMS with tracking details once your order ships.</p>],
        ['Domestic shipping (India)', <ul>
          <li><strong>Standard:</strong> 3–7 business days · ₹99, free on orders above ₹1,999.</li>
          <li><strong>Express:</strong> 1–3 business days in metro cities · additional ₹199.</li>
          <li>Cash on Delivery available on most PIN codes for orders up to ₹10,000 (₹49 handling fee).</li>
        </ul>],
        ['International shipping', <ul>
          <li><strong>Standard:</strong> 6–12 business days · $8, free on orders above $75.</li>
          <li><strong>Express:</strong> 3–5 business days · additional $18.</li>
          <li>Customs duties and import taxes may apply depending on your country. Where possible these are estimated at checkout; otherwise they are payable by the recipient.</li>
        </ul>],
        ['Tracking', <p>Track your shipment any time via the link in your shipping email or on our <Link to="/track-order">Track Order</Link> page.</p>],
        ['Delays & failed deliveries', <p>Delivery may be delayed by weather, strikes, customs or other events beyond our control. If a delivery fails after three attempts, the package is returned to us and we will contact you to reship or refund (less shipping fees).</p>],
        ['Contact', <Contact />],
      ]}
    />
  )
}

export function CookiePolicy() {
  return (
    <LegalPage
      title="Cookie Policy"
      intro="This policy explains how we use cookies and similar technologies on our website."
      sections={[
        ['What are cookies?', <p>Cookies are small text files stored on your device when you visit a website. They help the site remember your actions and preferences (like your bag, currency and login) over time.</p>],
        ['Cookies we use', <ul>
          <li><strong>Strictly necessary:</strong> keep you signed in, remember your bag, secure checkout and payments. These cannot be switched off.</li>
          <li><strong>Preferences:</strong> remember your currency, region and cookie choices.</li>
          <li><strong>Analytics (optional):</strong> help us understand how visitors use the site so we can improve it (e.g. Google Analytics).</li>
          <li><strong>Marketing (optional):</strong> used to show relevant ads on other platforms (e.g. Meta Pixel, Google Ads).</li>
        </ul>],
        ['Managing cookies', <p>When you first visit, you can accept all cookies or only essential ones using our cookie banner. You can also block or delete cookies in your browser settings, although some parts of the site may not work properly without them.</p>],
        ['Third-party cookies', <p>Payment gateways (Razorpay, Stripe) and other third-party services may set their own cookies for fraud prevention and security. These are governed by their own privacy policies.</p>],
        ['Contact', <Contact />],
      ]}
    />
  )
}
