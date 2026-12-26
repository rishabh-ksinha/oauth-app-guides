// Every app gets the same questions. The model may only pick one of the listed answers, or refuse.
// It never writes a sentence of the guide, so a page it reads can't put words in our mouth.

export type Question = {
  key: string;
  group: "start" | "live" | "review" | "tech";
  short: string; // how the question reads in the guide
  ask: string; // how we ask the model
  options?: Record<string, string>; // missing = a yes/no question
  say?: Record<string, string>; // the same answers, short, for the guide
  main?: boolean; // the guide leans on this one, so we look twice and want a line from the provider
  proof?: RegExp; // what a line that proves it tends to contain
  email?: string; // what to ask the provider if nobody publishes the answer
};

// A marketplace listing often asks for much more than going live does, so we keep the two apart.
const BEFORE = "Before it lets outside customers connect (leaving aside what is only needed for a marketplace listing), the provider";

const time = /\b(\d+|one|two|three|four|five|six|few|several|couple of)\s*(?:-|–|to|or)?\s*(?:\d+|two|three|four|five|six|eight|ten)?\s*(?:business|working|calendar)?\s*(hours?|days?|weeks?|months?)\b/i;

export const QUESTIONS: Question[] = [
  {
    key: "oauth", group: "start", main: true,
    short: "Can outside products connect with OAuth?",
    ask: "Can a third-party product connect its customers' accounts at this provider through an OAuth 2.0 sign-in and consent screen?",
    say: { user: "Yes", server: "Only with a client ID made inside each customer's account", key: "No, API keys only", none: "No public API" },
    options: {
      user: "Yes. Users of a third-party product can sign in and approve access through OAuth 2.0",
      server: "Only server-to-server OAuth, with a client ID and secret made inside each customer's own account",
      key: "No. Only API keys, personal tokens or basic authentication",
      none: "There is no public API for outside developers",
    },
    proof: /oauth|authorization code/i,
    email: "Do you support OAuth 2.0 (authorization code) for third-party products?",
  },
  {
    key: "create", group: "start", main: true,
    short: "How do you get a client ID?",
    ask: "How does an outside software developer get an OAuth client ID and client secret for this provider?",
    say: { self: "You create it yourself", paid: "You create it yourself, on a paid plan", request: "You ask them for it", partner: "You become a partner first" },
    options: {
      self: "Any developer can create the OAuth app themselves in a developer portal or account settings, right away. A free developer or partner account that anyone can open counts",
      paid: "The developer creates it themselves, but only with a paid plan or paid account of the product",
      request: "The developer has to email, fill in a request form or contact the provider, and wait to be given access",
      partner: "The developer first has to be accepted into a partner programme, or sign a partner agreement, before getting any credentials",
    },
    proof: /(creat|regist|new|generat|request|apply|contact).{0,60}(app\b|application|integration|client|credential|key|partner|access)|client id|developer (portal|account|cent|console)/i,
    email: "How do we get a client ID and secret for a product that serves many of your customers?",
  },
  {
    key: "sandbox", group: "start", main: true,
    short: "Can you test before any approval?",
    ask: "A developer can test the OAuth sign-in for free, with a sandbox, demo, trial or developer account, before any review or approval.",
    proof: /sandbox|demo|developer account|test (account|compan|user|org|environment|store)|trial|development (store|account|mode)/i,
    email: "Is there a sandbox or test account we can use before approval?",
  },
  {
    key: "gate", group: "live", main: true,
    short: "What stands between you and real customers?",
    ask: "What has to happen before customers of many different companies can connect through this OAuth app in production?",
    say: { none: "Nothing", cap: "A limit, until they approve you or you pay for more", review: "Their review", security: "Their review and a security check", partner: "A partner agreement", admin: "Each customer's admin" },
    options: {
      none: "Nothing. The app works for any customer as soon as it is created",
      cap: "It works for a limited number of users, installs or connections until the provider verifies, certifies or approves it, or until a higher tier is bought",
      review: "The provider has to review or approve the app before any outside customer can connect",
      security: "The provider requires a security assessment or penetration test on top of a review",
      partner: "The developer has to sign a partner agreement or be accepted into a partner programme before outside customers can connect",
      admin: "There is no provider review, but an administrator at each customer has to approve or install the app",
    },
    proof: /review|approv|verif|certif|publish|unverified|uncertified|go[- ]?live|promot|maximum|limited to|up to|any (user|customer|account)|partner (program|agreement)|must (join|sign|be accepted)/i,
    email: "What has to happen before customers outside our company can connect? Is there a review?",
  },
  {
    key: "wait", group: "live", main: true,
    short: "How long does approval take?",
    ask: "How long does the provider say its app review, verification, certification or approval takes?",
    say: { no_review: "There is no review", days: "Up to a week", weeks2: "One to two weeks", weeks6: "Two to six weeks", longer: "More than six weeks", unpublished: "They don't say" },
    options: {
      no_review: "There is no review or approval by the provider",
      days: "Up to one week",
      weeks2: "One to two weeks",
      weeks6: "Two to six weeks",
      longer: "More than six weeks",
      unpublished: "The provider does not publish how long it takes",
    },
    proof: time,
    email: "How long does the review usually take, from sending it to going live?",
  },
  {
    key: "cost", group: "live", main: true,
    short: "What does going live cost?",
    ask: "What does the provider charge a developer for running an OAuth app that other companies' accounts connect to?",
    say: { free: "Nothing", plan: "A paid plan", api: "API use, or a developer tier", review: "A review, listing or partner fee", security: "A security assessment", unpublished: "They don't say" },
    options: {
      free: "Nothing",
      plan: "A paid plan or subscription of the product is needed",
      api: "API usage, connections or a developer tier are charged for",
      review: "A review, listing or partner fee",
      security: "The developer has to pay for a security assessment",
      unpublished: "The provider does not say",
    },
    proof: /[$€£]\s?\d|\bfee\b|\bfree\b|no charge|pricing|paid (plan|account|tier)|subscription|per month/i,
    email: "Is there any fee for the app, the review or API use?",
  },
  {
    key: "admin", group: "live",
    short: "Does each customer's admin have to approve?",
    ask: "At each customer company, an administrator has to approve, install or enable the app before ordinary users can connect.",
    proof: /(admin|administrator|account owner).{0,80}(approv|consent|install|enabl|allow|authori[sz](?!ation (code|grant|server|url|endpoint))|permission)/i, // "the Shopify admin, or the authorization code grant" isn't about a person
  },
  {
    key: "listing", group: "live",
    short: "Do you have to be in their marketplace?",
    ask: "The app has to be listed in the provider's marketplace or app store before outside customers can connect to it.",
    proof: /marketplace|app ?store|app directory|(un)?listed/i,
  },
  {
    key: "open", group: "live", // the "gate" question asked the other way round. If the two disagree, we say so
    short: "Can customers connect without any review?",
    ask: "An app that stays out of the provider's marketplace, such as a private or unlisted app shared with a link, can be connected by customers at other companies, even if only up to a limit, without the provider reviewing it first. Test users and the developer's own company don't count.",
    proof: /unlisted|not listed|unpublished|no (review|approval)|private (app|distribut|integration|invite)|(direct|shar|install)\w*.{0,24}\b(link|url)\b|without (a |any |our |being |going |needing )?(review|approv|listed|listing|publish|marketplace)|(n't|not) (have to|need|require).{0,40}(review|approv|listed|submi)|any (user|workspace|account|customer|compan|organi[sz]ation)|public(ly)? distribut/i,
  },
  {
    key: "partner", group: "live", // asked on its own because it's the wait people find out about last
    short: "Do you have to become a partner?",
    ask: "Before customers at many different companies can connect, the developer has to be accepted into a partner programme or sign a partner agreement. Signing up for a free account doesn't count.",
    proof: /partner(ship)? (program|programme|agreement)|(join|become|apply).{0,40}partner|partners? (only|must)/i,
  },
  {
    key: "switch", group: "live",
    short: "Are live keys separate from test keys?",
    ask: "Going live needs separate production credentials, or a go-live or promotion step after testing.",
    proof: /(production|live) (key|credential|client|environment|account|app)|go[- ]?live|promot/i,
  },
  { key: "video", group: "review", short: "a screen recording of the connection working", ask: `${BEFORE} asks for a demo video or screen recording.`, proof: /video|screen ?(cast|recording)/i },
  { key: "privacy", group: "review", short: "a public privacy policy", ask: `${BEFORE} asks for a public privacy policy URL.`, proof: /privacy (policy|notice|statement)/i },
  { key: "domain", group: "review", short: "proof that you own your domain", ask: `${BEFORE} asks the developer to verify ownership of a web domain.`, proof: /domain.{0,60}(verif|own)|(verif|own).{0,60}domain/i },
  { key: "business", group: "review", short: "proof that your company is registered", ask: `${BEFORE} asks for proof of a registered business, or a company verification.`, proof: /(business|company|organi[sz]ation|legal entity).{0,60}(verif|regist|certificate|document)|verif\w*.{0,40}(business|company|organi[sz]ation|identity)/i },
  { key: "login", group: "review", short: "a test login for their reviewer", ask: `${BEFORE} asks for a test account or login so a reviewer can try the app.`, proof: /(test|demo|review(er)?).{0,30}(account|login|credential|user)/i },
  { key: "customers", group: "review", short: "a minimum number of live customers", ask: `${BEFORE} asks for a minimum number of live customers, installs or connections.`, proof: /(at least|minimum|\d+ or more|more than).{0,40}(customer|install|connection|merchant|organi[sz]ation|user|account)/i },
  { key: "security", group: "review", short: "a security questionnaire or test", ask: `${BEFORE} asks for a security questionnaire, security assessment or penetration test.`, proof: /security (assessment|questionnaire|review|audit|test|check|self)|penetration|pen ?test|\bCASA\b|SOC ?2|ISO ?27001/i },
  {
    key: "scopes", group: "tech",
    short: "Do scopes have to be set on the app first?",
    ask: "The scopes an app may ask for have to be selected on the app in the provider's portal before they can be requested.",
    proof: /scope.{0,80}(select|choose|add|configur|enabl|setting|tick|check)|(select|choose|add|configur|enabl|tick|check).{0,60}scope/i,
  },
  {
    key: "special", group: "tech",
    short: "Do some scopes need extra approval?",
    ask: "Some scopes or API permissions need extra approval from the provider, beyond creating the app.",
    proof: /(scope|permission).{0,80}(approv|review|request|restricted|sensitive|verif)/i,
  },
  {
    key: "expires", group: "tech",
    short: "Do connections run out?",
    ask: "Refresh tokens stop working after a fixed time, or after a time of not being used, so the user has to connect again.",
    proof: /(refresh[_ ]token|grant|connection|authori[sz]ation).{0,120}(expir|valid|last|inactiv|unused|\d+ (day|month|year))|unused refresh/i,
    email: "How long do refresh tokens last if a customer doesn't use the connection?",
  },
  {
    key: "rotates", group: "tech",
    short: "Does each refresh replace the token?",
    ask: "Every time the access token is refreshed the provider returns a new refresh token, and the old refresh token stops working.",
    proof: /(new|replac|rotat|single[- ]use|one[- ]time|old|previous|invalidat).{0,60}refresh[_ ]token|refresh[_ ]token.{0,80}(new|replac|rotat|single|once|invalidat)/i,
  },
  {
    key: "pkce", group: "tech",
    short: "Is PKCE needed?",
    ask: "Does this provider's OAuth flow use PKCE (Proof Key for Code Exchange)?",
    say: { required: "Yes", supported: "Supported, not required", no: "No" },
    options: {
      required: "PKCE is required",
      supported: "PKCE is supported or recommended, but not required",
      no: "PKCE is not supported or not mentioned",
    },
    proof: /pkce|code_challenge|proof key/i,
  },
  {
    key: "hosts", group: "tech",
    short: "Does the address change per customer?",
    ask: "The OAuth or API web address differs by customer, for example by region, data centre or company subdomain.",
    proof: /(region|data ?cent|subdomain|instance|account-specific|base (url|path|uri)).{0,80}(url|host|endpoint|domain|api)/i,
  },
];

/** An answer in a few words. */
export const say = (key: string, value: string) => value === "unsure" ? "Not sure" : byKey[key].say?.[value] ?? value.replace(/^./, (c) => c.toUpperCase());

/** The answer the way a guide shows it. */
export const told = (a: { key: string; value: string; text?: string }) => a.text ?? say(a.key, a.value);

export const MAIN = QUESTIONS.filter((q) => q.main);
export const byKey = Object.fromEntries(QUESTIONS.map((q) => [q.key, q])) as Record<string, Question>;
