import type { MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import type { ComposioIntegrationItem } from '@verdent/shared';

export const PLUGIN_DESCRIPTION_I18N: Readonly<Record<string, MessageDescriptor>> = {
  _1password: msg({
    id: 'plugin.description._1password',
    message: 'Create, find, update, and organize passwords and secure vault items.',
  }),
  _21risk: msg({
    id: 'plugin.description._21risk',
    message: 'Review compliance findings, risks, and business intelligence records.',
  }),
  _2chat: msg({
    id: 'plugin.description._2chat',
    message: 'Manage WhatsApp contacts, messages, groups, and account activity.',
  }),
  ably: msg({
    id: 'plugin.description.ably',
    message: 'Create, search, and manage channels, messages, and requests in Ably.',
  }),
  abstract: msg({
    id: 'plugin.description.abstract',
    message: 'Validate email reputation, VAT categories, and international bank accounts.',
  }),
  abuselpdb: msg({
    id: 'plugin.description.abuselpdb',
    message: 'Search and retrieve address, ips, and reports in AbuseIPDB.',
  }),
  abyssale: msg({
    id: 'plugin.description.abyssale',
    message: 'Create, search, and manage projects in Abyssale.',
  }),
  accredible_certificates: msg({
    id: 'plugin.description.accredible_certificates',
    message: 'Create, organize, and distribute digital certificates, badges, and credentials.',
  }),
  acculynx: msg({
    id: 'plugin.description.acculynx',
    message: 'Create, search, and manage jobs, appointments, and companies in Acculynx.',
  }),
  active_campaign: msg({
    id: 'plugin.description.active_campaign',
    message: 'Create, search, and manage campaigns, contacts, and deals in ActiveCampaign.',
  }),
  active_trail: msg({
    id: 'plugin.description.active_trail',
    message: 'Create, search, and manage campaigns, reports, and contacts in ActiveTrail.',
  }),
  addressfinder: msg({
    id: 'plugin.description.addressfinder',
    message: 'Autocomplete and verify addresses, emails, phone numbers, and locations.',
  }),
  addresszen: msg({
    id: 'plugin.description.addresszen',
    message: 'Resolve and verify deliverable addresses across the United States.',
  }),
  adrapid: msg({
    id: 'plugin.description.adrapid',
    message:
      'Search and retrieve images & design workflows and ads & conversion workflows in Adrapid.',
  }),
  adyntel: msg({
    id: 'plugin.description.adyntel',
    message: 'Research LinkedIn, Google, Meta, and TikTok ads and keywords.',
  }),
  aeroleads: msg({
    id: 'plugin.description.aeroleads',
    message: 'Search and retrieve contact management workflows and crm workflows in Aeroleads.',
  }),
  affinda: msg({
    id: 'plugin.description.affinda',
    message: 'Create, search, and manage documents, workspaces, and collections in Affinda.',
  }),
  affinity: msg({
    id: 'plugin.description.affinity',
    message: 'Manage people, organizations, lists, opportunities, and relationship data.',
  }),
  agencyzoom: msg({
    id: 'plugin.description.agencyzoom',
    message: 'Create, search, and manage leads, customers, and tasks in AgencyZoom.',
  }),
  agent_mail: msg({
    id: 'plugin.description.agent_mail',
    message: 'Create, search, and manage emails and messages in Agent Mail.',
  }),
  agentql: msg({
    id: 'plugin.description.agentql',
    message: 'Create, search, and manage sessions in Agentql.',
  }),
  agenty: msg({
    id: 'plugin.description.agenty',
    message: 'Search and extract projects, workflows, and schedules in Agenty.',
  }),
  agiled: msg({
    id: 'plugin.description.agiled',
    message: 'Create, search, and manage projects, tasks, and tickets in Agiled.',
  }),
  agility_cms: msg({
    id: 'plugin.description.agility_cms',
    message: 'Create, search, and manage contents and pages in Agility CMS.',
  }),
  ahrefs: msg({
    id: 'plugin.description.ahrefs',
    message: 'Research keywords, backlinks, competitors, rankings, and website performance.',
  }),
  ai_ml_api: msg({
    id: 'plugin.description.ai_ml_api',
    message: 'Create, search, and manage messages in AI/ML API.',
  }),
  airtable: msg({
    id: 'plugin.description.airtable',
    message: 'Read, create, update, and organize bases, tables, and records.',
  }),
  aivoov: msg({
    id: 'plugin.description.aivoov',
    message:
      'Search and retrieve artificial intelligence workflows and video & audio workflows in Aivoov.',
  }),
  alchemy: msg({
    id: 'plugin.description.alchemy',
    message: 'Search and retrieve address, collections, and transactions in Alchemy.',
  }),
  algodocs: msg({
    id: 'plugin.description.algodocs',
    message:
      'Search and retrieve ai document extraction workflows and documents workflows in Algodocs.',
  }),
  algolia: msg({
    id: 'plugin.description.algolia',
    message: 'Validate and manage tasks, records, and users in Algolia.',
  }),
  all_images_ai: msg({
    id: 'plugin.description.all_images_ai',
    message: 'Create, search, and manage webhooks, endpoints, and images in All Images AI.',
  }),
  alpaca: msg({
    id: 'plugin.description.alpaca',
    message: 'Create, search, and manage accounts, assets, and orders in Alpaca.',
  }),
  alpha_vantage: msg({
    id: 'plugin.description.alpha_vantage',
    message: 'Search and retrieve calendars, status, and companies in Alpha Vantage.',
  }),
  altoviz: msg({
    id: 'plugin.description.altoviz',
    message: 'Create, search, and manage customers, products, and invoices in Altoviz.',
  }),
  alttext_ai: msg({
    id: 'plugin.description.alttext_ai',
    message: 'Search and extract images, assets, and accounts in AltText.ai.',
  }),
  amara: msg({
    id: 'plugin.description.amara',
    message: 'Create, search, and manage videos, activities, and teams in Amara.',
  }),
  ambee: msg({
    id: 'plugin.description.ambee',
    message: 'Search and retrieve developer tools workflows in Ambee.',
  }),
  ambient_weather: msg({
    id: 'plugin.description.ambient_weather',
    message:
      'Search and retrieve internet of things workflows and developer tools workflows in Ambient Weather.',
  }),
  amcards: msg({
    id: 'plugin.description.amcards',
    message:
      'Search and retrieve marketing automation workflows and customer appreciation workflows in Amcards.',
  }),
  amplitude: msg({
    id: 'plugin.description.amplitude',
    message: 'Analyze events, cohorts, funnels, retention, and product behavior.',
  }),
  anchor_browser: msg({
    id: 'plugin.description.anchor_browser',
    message: 'Create, search, and manage tasks, sessions, and contents in Anchor Browser.',
  }),
  anonyflow: msg({
    id: 'plugin.description.anonyflow',
    message: 'Access and manage security & identity tools workflows in Anonyflow.',
  }),
  anthropic_administrator: msg({
    id: 'plugin.description.anthropic_administrator',
    message: 'Create, search, and manage messages in Anthropic Administrator.',
  }),
  apaleo: msg({
    id: 'plugin.description.apaleo',
    message: 'Create, search, and manage groups in Apaleo.',
  }),
  api_bible: msg({
    id: 'plugin.description.api_bible',
    message: 'Search and retrieve developer tools workflows in API.Bible.',
  }),
  api_labz: msg({
    id: 'plugin.description.api_labz',
    message: 'Search and retrieve deals in API Labz.',
  }),
  api_ninjas: msg({
    id: 'plugin.description.api_ninjas',
    message: 'Validate and manage emails, users, and calendars in API Ninjas.',
  }),
  api_sports: msg({
    id: 'plugin.description.api_sports',
    message: 'Search and retrieve developer tools workflows in API-Sports.',
  }),
  api2pdf: msg({
    id: 'plugin.description.api2pdf',
    message: 'Search and extract status in API2PDF.',
  }),
  apiflash: msg({
    id: 'plugin.description.apiflash',
    message: 'Search and retrieve posts in Apiflash.',
  }),
  apify: msg({
    id: 'plugin.description.apify',
    message: 'Create, search, and manage requests, tasks, and posts in Apify.',
  }),
  apify_mcp: msg({
    id: 'plugin.description.apify_mcp',
    message: 'Run scraping actors, automate browsers, and retrieve structured web data.',
  }),
  apilio: msg({
    id: 'plugin.description.apilio',
    message: 'Search and retrieve internet of things workflows in Apilio.',
  }),
  apipie_ai: msg({
    id: 'plugin.description.apipie_ai',
    message: 'Transcribe and translate collections, documents, and files in APIpie AI.',
  }),
  apiverve: msg({
    id: 'plugin.description.apiverve',
    message: 'Search and retrieve developer tools workflows in Apiverve.',
  }),
  apollo: msg({
    id: 'plugin.description.apollo',
    message: 'Find and enrich contacts, companies, leads, and sales opportunities.',
  }),
  appcircle: msg({
    id: 'plugin.description.appcircle',
    message: 'Create, search, and manage webhooks, activities, and groups in Appcircle.',
  }),
  appdrag: msg({
    id: 'plugin.description.appdrag',
    message: 'Create, search, and manage posts in AppDrag.',
  }),
  appointo: msg({
    id: 'plugin.description.appointo',
    message: 'Create, search, and manage bookings, appointments, and subscriptions in Appointo.',
  }),
  appveyor: msg({
    id: 'plugin.description.appveyor',
    message: 'Create, search, and manage badges, projects, and status in Appveyor.',
  }),
  aryn: msg({
    id: 'plugin.description.aryn',
    message: 'Generate and manage documents in Aryn.',
  }),
  asana: msg({
    id: 'plugin.description.asana',
    message: 'Create, update, and organize tasks, projects, teams, and portfolios.',
  }),
  ascora: msg({
    id: 'plugin.description.ascora',
    message: 'Create, search, and manage customers, contacts, and attachments in Ascora.',
  }),
  ashby: msg({
    id: 'plugin.description.ashby',
    message: 'Create, search, and manage jobs, locations, and forms in Ashby.',
  }),
  asin_data_api: msg({
    id: 'plugin.description.asin_data_api',
    message: 'Create, search, and manage collections in ASIN Data API.',
  }),
  astica_ai: msg({
    id: 'plugin.description.astica_ai',
    message:
      'Analyze and explore artificial intelligence workflows and ai models workflows in Astica AI.',
  }),
  async_interview: msg({
    id: 'plugin.description.async_interview',
    message: 'Create, search, and manage jobs in Async Interview.',
  }),
  attio: msg({
    id: 'plugin.description.attio',
    message: 'Manage companies, people, records, lists, and CRM workflows.',
  }),
  autobound: msg({
    id: 'plugin.description.autobound',
    message: 'Generate and manage contents in Autobound.',
  }),
  autom: msg({
    id: 'plugin.description.autom',
    message: 'Access and manage ai web scraping workflows and developer tools workflows in Autom.',
  }),
  ayrshare: msg({
    id: 'plugin.description.ayrshare',
    message: 'Create, search, and manage posts and schedules in Ayrshare.',
  }),
  backendless: msg({
    id: 'plugin.description.backendless',
    message: 'Validate and manage users, files, and maps in Backendless.',
  }),
  bamboohr: msg({
    id: 'plugin.description.bamboohr',
    message: 'Create, search, and manage jobs, companies, and requests in BambooHR.',
  }),
  bannerbear: msg({
    id: 'plugin.description.bannerbear',
    message: 'Create, search, and manage projects, webhooks, and videos in Bannerbear.',
  }),
  bart: msg({
    id: 'plugin.description.bart',
    message: 'Create, search, and manage schedules and status in Bart.',
  }),
  basecamp: msg({
    id: 'plugin.description.basecamp',
    message: 'Validate and manage cards, posts, and messages in Basecamp.',
  }),
  baselinker: msg({
    id: 'plugin.description.baselinker',
    message: 'Create, search, and manage orders, products, and status in Baselinker.',
  }),
  baserow: msg({
    id: 'plugin.description.baserow',
    message: 'Validate and manage pages, emails, and users in Baserow.',
  }),
  basin: msg({
    id: 'plugin.description.basin',
    message: 'Create, search, and manage forms, projects, and webhooks in Basin.',
  }),
  beaconchain: msg({
    id: 'plugin.description.beaconchain',
    message: 'Create, search, and manage address and posts in beaconcha.in.',
  }),
  beaconstac: msg({
    id: 'plugin.description.beaconstac',
    message: 'Create, search, and manage users and products in Beaconstac.',
  }),
  beamer: msg({
    id: 'plugin.description.beamer',
    message: 'Search and retrieve posts in Beamer.',
  }),
  beeminder: msg({
    id: 'plugin.description.beeminder',
    message: 'Create, search, and manage users in Beeminder.',
  }),
  bench: msg({
    id: 'plugin.description.bench',
    message: 'Access and manage developer tools workflows in Bench.',
  }),
  benchmark_email: msg({
    id: 'plugin.description.benchmark_email',
    message: 'Generate and manage emails, contacts, and reports in Benchmark Email.',
  }),
  benzinga: msg({
    id: 'plugin.description.benzinga',
    message: 'Search and retrieve calendars in Benzinga.',
  }),
  bestbuy: msg({
    id: 'plugin.description.bestbuy',
    message: 'Search and retrieve products and reviews in Bestbuy.',
  }),
  better_proposals: msg({
    id: 'plugin.description.better_proposals',
    message: 'Create, search, and manage companies and documents in Better Proposals.',
  }),
  better_stack: msg({
    id: 'plugin.description.better_stack',
    message: 'Monitor and manage status, pages, and groups in Better Stack.',
  }),
  bettercontact: msg({
    id: 'plugin.description.bettercontact',
    message: 'Find and enrich leads in Bettercontact.',
  }),
  bidsketch: msg({
    id: 'plugin.description.bidsketch',
    message: 'Create, search, and manage posts, webhooks, and contents in Bidsketch.',
  }),
  big_data_cloud: msg({
    id: 'plugin.description.big_data_cloud',
    message: 'Search and retrieve address, ips, and users in BigDataCloud.',
  }),
  bigmailer: msg({
    id: 'plugin.description.bigmailer',
    message: 'Create, search, and manage contacts, campaigns, and users in Bigmailer.',
  }),
  bigml: msg({
    id: 'plugin.description.bigml',
    message: 'Create, search, and manage projects in Bigml.',
  }),
  bigpicture_io: msg({
    id: 'plugin.description.bigpicture_io',
    message: 'Search and retrieve companies and ips in BigPicture.io.',
  }),
  bitbucket: msg({
    id: 'plugin.description.bitbucket',
    message: 'Manage repositories, branches, pull requests, issues, and pipelines.',
  }),
  bitquery: msg({
    id: 'plugin.description.bitquery',
    message: 'Create, search, and manage databases in Bitquery.',
  }),
  bitwarden: msg({
    id: 'plugin.description.bitwarden',
    message: 'Create, search, and manage members, groups, and subscriptions in Bitwarden.',
  }),
  blackbaud: msg({
    id: 'plugin.description.blackbaud',
    message: 'Create, search, and manage payments and transactions in Blackbaud.',
  }),
  blackboard: msg({
    id: 'plugin.description.blackboard',
    message: 'Generate and manage courses, groups, and users in Blackboard.',
  }),
  blazemeter: msg({
    id: 'plugin.description.blazemeter',
    message: 'Validate and manage users, workspaces, and projects in Blazemeter.',
  }),
  blocknative: msg({
    id: 'plugin.description.blocknative',
    message: 'Search and retrieve transactions in Blocknative.',
  }),
  boldsign: msg({
    id: 'plugin.description.boldsign',
    message: 'Create, search, and manage documents, files, and requests in Boldsign.',
  }),
  bolna: msg({
    id: 'plugin.description.bolna',
    message: 'Create, search, and manage phones, schedules, and status in Bolna.',
  }),
  boloforms: msg({
    id: 'plugin.description.boloforms',
    message: 'Search and retrieve signatures workflows and documents workflows in Boloforms.',
  }),
  bolt_iot: msg({
    id: 'plugin.description.bolt_iot',
    message: 'Search and retrieve status in Bolt Iot.',
  }),
  bonsai: msg({
    id: 'plugin.description.bonsai',
    message: 'Search and retrieve databases workflows and developer tools workflows in Bonsai.',
  }),
  bookingmood: msg({
    id: 'plugin.description.bookingmood',
    message: 'Create, search, and manage products, calendars, and sites in Bookingmood.',
  }),
  booqable: msg({
    id: 'plugin.description.booqable',
    message: 'Create, search, and manage products, orders, and customers in Booqable.',
  }),
  borneo: msg({
    id: 'plugin.description.borneo',
    message: 'Discover sensitive data, schedule scans, and manage privacy remediation.',
  }),
  botbaba: msg({
    id: 'plugin.description.botbaba',
    message: 'Create, search, and manage webhooks, events, and contacts in Botbaba.',
  }),
  botpress: msg({
    id: 'plugin.description.botpress',
    message: 'Validate and manage workspaces, accounts, and files in Botpress.',
  }),
  botsonic: msg({
    id: 'plugin.description.botsonic',
    message: 'Create, search, and manage files in Botsonic.',
  }),
  botstar: msg({
    id: 'plugin.description.botstar',
    message: 'Create, search, and manage users in Botstar.',
  }),
  bouncer: msg({
    id: 'plugin.description.bouncer',
    message: 'Validate and manage jobs, requests, and emails in Bouncer.',
  }),
  box: msg({
    id: 'plugin.description.box',
    message: 'Search and extract files, folders, and users in Box.',
  }),
  boxhero: msg({
    id: 'plugin.description.boxhero',
    message: 'Create, search, and manage locations, members, and teams in Boxhero.',
  }),
  brandfetch: msg({
    id: 'plugin.description.brandfetch',
    message: 'Search and retrieve transactions in Brandfetch.',
  }),
  breathehr: msg({
    id: 'plugin.description.breathehr',
    message: 'Create, search, and manage requests, companies, and courses in Breathe HR.',
  }),
  breeze: msg({
    id: 'plugin.description.breeze',
    message: 'Create, search, and manage projects, cards, and workspaces in Breeze.',
  }),
  breezy_hr: msg({
    id: 'plugin.description.breezy_hr',
    message: 'Create, search, and manage webhooks, endpoints, and users in Breezy Hr.',
  }),
  brevo: msg({
    id: 'plugin.description.brevo',
    message: 'Manage contacts, campaigns, transactional messages, and marketing automation.',
  }),
  brex: msg({
    id: 'plugin.description.brex',
    message: 'Create, search, and manage cards, webhooks, and users in Brex.',
  }),
  brightdata: msg({
    id: 'plugin.description.brightdata',
    message: 'Search and retrieve status in Bright Data.',
  }),
  brilliant_directories: msg({
    id: 'plugin.description.brilliant_directories',
    message: 'Create, search, and manage users, leads, and groups in Brilliant Directories.',
  }),
  browseai: msg({
    id: 'plugin.description.browseai',
    message: 'Monitor and manage tasks, status, and webhooks in Browseai.',
  }),
  browser_tool: msg({
    id: 'plugin.description.browser_tool',
    message: 'Create, search, and manage tasks, files, and sessions in Browser Tool.',
  }),
  browserbase_tool: msg({
    id: 'plugin.description.browserbase_tool',
    message: 'Create browser sessions, automate pages, and inspect web activity.',
  }),
  browserless: msg({
    id: 'plugin.description.browserless',
    message: 'Search and extract contents and files in Browserless.',
  }),
  btcpay_server: msg({
    id: 'plugin.description.btcpay_server',
    message: 'Create, search, and manage payments, users, and requests in BTCPay Server.',
  }),
  bubble: msg({
    id: 'plugin.description.bubble',
    message: 'Create, search, and manage files, workflows, and posts in Bubble.',
  }),
  bugbug: msg({
    id: 'plugin.description.bugbug',
    message: 'Search and retrieve developer tools workflows in Bugbug.',
  }),
  bugherd: msg({
    id: 'plugin.description.bugherd',
    message: 'Create, search, and manage projects, attachments, and tasks in Bugherd.',
  }),
  bugsnag: msg({
    id: 'plugin.description.bugsnag',
    message: 'Create, search, and manage projects, events, and teams in Bugsnag.',
  }),
  buildkite: msg({
    id: 'plugin.description.buildkite',
    message: 'Search and retrieve pipelines and users in Buildkite.',
  }),
  builtwith: msg({
    id: 'plugin.description.builtwith',
    message: 'Create, search, and manage files and products in BuiltWith.',
  }),
  bunnycdn: msg({
    id: 'plugin.description.bunnycdn',
    message: 'Validate and manage databases, groups, and users in BunnyCDN.',
  }),
  byteforms: msg({
    id: 'plugin.description.byteforms',
    message: 'Create, search, and manage forms in Byteforms.',
  }),
  cabinpanda: msg({
    id: 'plugin.description.cabinpanda',
    message: 'Create, search, and manage forms in Cabinpanda.',
  }),
  cal: msg({
    id: 'plugin.description.cal',
    message: 'Create bookings, manage schedules, and coordinate availability.',
  }),
  calendarhero: msg({
    id: 'plugin.description.calendarhero',
    message: 'Create, search, and manage users, meetings, and contacts in CalendarHero.',
  }),
  calendly: msg({
    id: 'plugin.description.calendly',
    message: 'Schedule meetings, manage event types, and track invitees.',
  }),
  callerapi: msg({
    id: 'plugin.description.callerapi',
    message: 'Search and retrieve webhooks, phones, and users in Callerapi.',
  }),
  callingly: msg({
    id: 'plugin.description.callingly',
    message: 'Create, search, and manage teams, webhooks, and leads in Callingly.',
  }),
  callpage: msg({
    id: 'plugin.description.callpage',
    message: 'Create, search, and manage posts, messages, and users in Callpage.',
  }),
  campaign_cleaner: msg({
    id: 'plugin.description.campaign_cleaner',
    message: 'Create, search, and manage campaigns and status in Campaign Cleaner.',
  }),
  campayn: msg({
    id: 'plugin.description.campayn',
    message: 'Create, search, and manage contacts and messages in Campayn.',
  }),
  canny: msg({
    id: 'plugin.description.canny',
    message: 'Create, search, and manage posts, users, and comments in Canny.',
  }),
  canva: msg({
    id: 'plugin.description.canva',
    message: 'Validate and manage designs, jobs, and assets in Canva.',
  }),
  canvas: msg({
    id: 'plugin.description.canvas',
    message: 'Manage courses, assignments, enrollments, grades, and learning content.',
  }),
  capsule_crm: msg({
    id: 'plugin.description.capsule_crm',
    message: 'Create, search, and manage projects, boards, and tasks in Capsule CRM.',
  }),
  carbone: msg({
    id: 'plugin.description.carbone',
    message: 'Generate and manage reports and status in Carbone.',
  }),
  cardly: msg({
    id: 'plugin.description.cardly',
    message: 'Generate and manage webhooks, users, and contacts in Cardly.',
  }),
  castingwords: msg({
    id: 'plugin.description.castingwords',
    message: 'Search and retrieve webhooks and orders in Castingwords.',
  }),
  cats: msg({
    id: 'plugin.description.cats',
    message: 'Create, search, and manage images in Cats.',
  }),
  cdr_platform: msg({
    id: 'plugin.description.cdr_platform',
    message: 'Search and retrieve posts in Cdr Platform.',
  }),
  celigo: msg({
    id: 'plugin.description.celigo',
    message: 'Generate and manage files, users, and jobs in Celigo.',
  }),
  census_bureau: msg({
    id: 'plugin.description.census_bureau',
    message: 'Search and retrieve address, databases, and locations in Census Bureau.',
  }),
  centralstationcrm: msg({
    id: 'plugin.description.centralstationcrm',
    message: 'Create, search, and manage events, contacts, and companies in CentralStationCRM.',
  }),
  certifier: msg({
    id: 'plugin.description.certifier',
    message: 'Create, search, and manage credentials, emails, and issues in Certifier.',
  }),
  chaser: msg({
    id: 'plugin.description.chaser',
    message: 'Create, search, and manage contacts, invoices, and customers in Chaser.',
  }),
  chatbotkit: msg({
    id: 'plugin.description.chatbotkit',
    message: 'Validate and manage conversations, contacts, and files in Chatbotkit.',
  }),
  chatfai: msg({
    id: 'plugin.description.chatfai',
    message:
      'Search and retrieve ai chatbots workflows and lifestyle & entertainment workflows in Chatfai.',
  }),
  chatwork: msg({
    id: 'plugin.description.chatwork',
    message: 'Create, search, and manage messages, tasks, and status in Chatwork.',
  }),
  chmeetings: msg({
    id: 'plugin.description.chmeetings',
    message: 'Create, search, and manage meetings, roles, and users in Chmeetings.',
  }),
  cincopa: msg({
    id: 'plugin.description.cincopa',
    message: 'Create, search, and manage assets and status in Cincopa.',
  }),
  circleci: msg({
    id: 'plugin.description.circleci',
    message: 'Validate and manage projects, pipelines, and jobs in CircleCI.',
  }),
  claid_ai: msg({
    id: 'plugin.description.claid_ai',
    message: 'Generate and manage images in Claid.ai.',
  }),
  classmarker: msg({
    id: 'plugin.description.classmarker',
    message: 'Create, search, and manage groups, users, and webhooks in Classmarker.',
  }),
  clearout: msg({
    id: 'plugin.description.clearout',
    message: 'Validate and manage emails, accounts, and companies in Clearout.',
  }),
  clickhouse: msg({
    id: 'plugin.description.clickhouse',
    message: 'Search and retrieve databases and tables in ClickHouse.',
  }),
  clickmeeting: msg({
    id: 'plugin.description.clickmeeting',
    message: 'Generate and manage sessions, files, and contacts in Clickmeeting.',
  }),
  clicksend: msg({
    id: 'plugin.description.clicksend',
    message: 'Validate and manage emails, posts, and address in ClickSend.',
  }),
  clickup: msg({
    id: 'plugin.description.clickup',
    message: 'Manage tasks, lists, spaces, goals, teams, and time tracking.',
  }),
  clientary: msg({
    id: 'plugin.description.clientary',
    message: 'Create, search, and manage projects, contacts, and invoices in Clientary.',
  }),
  clockify: msg({
    id: 'plugin.description.clockify',
    message: 'Generate and manage users, reports, and workspaces in Clockify.',
  }),
  close: msg({
    id: 'plugin.description.close',
    message: 'Create, search, and manage leads, notes, and tasks in Close.',
  }),
  cloudcart: msg({
    id: 'plugin.description.cloudcart',
    message: 'Generate and manage customers, address, and orders in Cloudcart.',
  }),
  cloudconvert: msg({
    id: 'plugin.description.cloudconvert',
    message: 'Create, search, and manage tasks, webhooks, and users in CloudConvert.',
  }),
  cloudflare: msg({
    id: 'plugin.description.cloudflare',
    message: 'Create, search, and manage records and accounts in Cloudflare.',
  }),
  cloudflare_api_key: msg({
    id: 'plugin.description.cloudflare_api_key',
    message: 'Create, search, and manage records, files, and ips in Cloudflare Api Key.',
  }),
  cloudflare_browser_rendering: msg({
    id: 'plugin.description.cloudflare_browser_rendering',
    message: 'Search and extract ai web scraping workflows in Cloudflare Browser Rendering.',
  }),
  cloudinary: msg({
    id: 'plugin.description.cloudinary',
    message: 'Generate and manage assets, folders, and files in Cloudinary.',
  }),
  cloudlayer: msg({
    id: 'plugin.description.cloudlayer',
    message: 'Create, search, and manage images, posts, and accounts in Cloudlayer.',
  }),
  cloudpress: msg({
    id: 'plugin.description.cloudpress',
    message: 'Search and retrieve accounts and documents in Cloudpress.',
  }),
  coassemble: msg({
    id: 'plugin.description.coassemble',
    message: 'Search and retrieve online courses workflows in Coassemble.',
  }),
  coda: msg({
    id: 'plugin.description.coda',
    message: 'Create, update, and organize docs, tables, rows, and pages.',
  }),
  codacy: msg({
    id: 'plugin.description.codacy',
    message: 'Create, search, and manage accounts, status, and users in Codacy.',
  }),
  codeinterpreter: msg({
    id: 'plugin.description.codeinterpreter',
    message: 'Run code, process files, and analyze data in a sandbox.',
  }),
  codemagic: msg({
    id: 'plugin.description.codemagic',
    message: 'Create, search, and manage groups, members, and teams in Codemagic.',
  }),
  codereadr: msg({
    id: 'plugin.description.codereadr',
    message: 'Generate and manage databases and users in Codereadr.',
  }),
  cody: msg({
    id: 'plugin.description.cody',
    message: 'Create, search, and manage documents, conversations, and folders in Cody.',
  }),
  coinbase: msg({
    id: 'plugin.description.coinbase',
    message: 'Search and retrieve products and assets in Coinbase.',
  }),
  coinmarketcal: msg({
    id: 'plugin.description.coinmarketcal',
    message: 'Search and retrieve events in CoinMarketCal.',
  }),
  coinmarketcap: msg({
    id: 'plugin.description.coinmarketcap',
    message: 'Search and retrieve maps in CoinMarketCap.',
  }),
  coinranking: msg({
    id: 'plugin.description.coinranking',
    message: 'Search and retrieve analytics workflows in Coinranking.',
  }),
  college_football_data: msg({
    id: 'plugin.description.college_football_data',
    message: 'Search and retrieve teams, groups, and users in College Football Data.',
  }),
  commcare: msg({
    id: 'plugin.description.commcare',
    message: 'Create, search, and manage forms, tables, and users in CommCare.',
  }),
  companyenrich: msg({
    id: 'plugin.description.companyenrich',
    message: 'Find and enrich jobs, status, and companies in Companyenrich.',
  }),
  composio: msg({
    id: 'plugin.description.composio',
    message: 'Discover, connect, and run tools across supported apps.',
  }),
  composio_search: msg({
    id: 'plugin.description.composio_search',
    message: 'Search across travel, shopping, finance, news, and local services.',
  }),
  confluence: msg({
    id: 'plugin.description.confluence',
    message: 'Search, create, update, and organize workspace pages and content.',
  }),
  connecteam: msg({
    id: 'plugin.description.connecteam',
    message: 'Generate and manage tasks in Connecteam.',
  }),
  constant_contact: msg({
    id: 'plugin.description.constant_contact',
    message: 'Create, search, and manage contacts, emails, and reports in Constant Contact.',
  }),
  contentful: msg({
    id: 'plugin.description.contentful',
    message: 'Validate and manage contents, assets, and webhooks in Contentful.',
  }),
  contentful_graphql: msg({
    id: 'plugin.description.contentful_graphql',
    message: 'Search and retrieve contents in Contentful Graphql.',
  }),
  context7_mcp: msg({
    id: 'plugin.description.context7_mcp',
    message: 'Find current library documentation and version-specific code examples.',
  }),
  control_d: msg({
    id: 'plugin.description.control_d',
    message: 'Create, search, and manage posts, folders, and schedules in Control D.',
  }),
  conversion_tools: msg({
    id: 'plugin.description.conversion_tools',
    message: 'Create, search, and manage files, tasks, and status in Conversion Tools.',
  }),
  convertapi: msg({
    id: 'plugin.description.convertapi',
    message: 'Create, search, and manage files, users, and jobs in Convertapi.',
  }),
  convex: msg({
    id: 'plugin.description.convex',
    message: 'Create, search, and manage projects in Convex.',
  }),
  conveyor: msg({
    id: 'plugin.description.conveyor',
    message: 'Create, search, and manage posts, documents, and requests in Conveyor.',
  }),
  convolo_ai: msg({
    id: 'plugin.description.convolo_ai',
    message: 'Generate and manage conversations in Convolo AI.',
  }),
  corrently: msg({
    id: 'plugin.description.corrently',
    message: 'Create, search, and manage status, locations, and posts in Corrently.',
  }),
  countdown_api: msg({
    id: 'plugin.description.countdown_api',
    message: 'Create, search, and manage collections, requests, and accounts in Countdown API.',
  }),
  coupa: msg({
    id: 'plugin.description.coupa',
    message: 'Create, search, and manage orders, groups, and invoices in Coupa.',
  }),
  craftmypdf: msg({
    id: 'plugin.description.craftmypdf',
    message: 'Create, search, and manage accounts and sessions in Craftmypdf.',
  }),
  crowdin: msg({
    id: 'plugin.description.crowdin',
    message: 'Validate and manage projects, files, and tasks in Crowdin.',
  }),
  crowterminal: msg({
    id: 'plugin.description.crowterminal',
    message: 'Validate and manage webhooks and status in CrowTerminal.',
  }),
  crustdata: msg({
    id: 'plugin.description.crustdata',
    message: 'Validate and manage posts, jobs, and companies in Crustdata.',
  }),
  cults: msg({
    id: 'plugin.description.cults',
    message: 'Create, search, and manage posts in Cults.',
  }),
  curated: msg({
    id: 'plugin.description.curated',
    message: 'Create, search, and manage emails and issues in Curated.',
  }),
  currencyscoop: msg({
    id: 'plugin.description.currencyscoop',
    message:
      'Search and retrieve developer tools workflows and analytics workflows in CurrencyScoop.',
  }),
  currents_api: msg({
    id: 'plugin.description.currents_api',
    message: 'Search and retrieve reports and users in Currents API.',
  }),
  cursor: msg({
    id: 'plugin.description.cursor',
    message: 'Search and retrieve conversations in Cursor.',
  }),
  customerio: msg({
    id: 'plugin.description.customerio',
    message: 'Create, search, and manage customers, events, and groups in Customer.io.',
  }),
  customgpt: msg({
    id: 'plugin.description.customgpt',
    message: 'Validate and manage projects, messages, and pages in Customgpt.',
  }),
  customjs: msg({
    id: 'plugin.description.customjs',
    message: 'Access and manage developer tools workflows in Customjs.',
  }),
  cutt_ly: msg({
    id: 'plugin.description.cutt_ly',
    message: 'Access and manage url shortener workflows and analytics workflows in Cutt.ly.',
  }),
  d2lbrightspace: msg({
    id: 'plugin.description.d2lbrightspace',
    message: 'Create, search, and manage courses, users, and roles in D2L Brightspace.',
  }),
  dadata_ru: msg({
    id: 'plugin.description.dadata_ru',
    message: 'Search and retrieve address, emails, and companies in DaData.ru.',
  }),
  daffy: msg({
    id: 'plugin.description.daffy',
    message: 'Create, search, and manage users in Daffy.',
  }),
  dailybot: msg({
    id: 'plugin.description.dailybot',
    message: 'Create, search, and manage messages, users, and workflows in Dailybot.',
  }),
  dart: msg({
    id: 'plugin.description.dart',
    message: 'Create, search, and manage tasks, attachments, and comments in Dart.',
  }),
  data247: msg({
    id: 'plugin.description.data247',
    message: 'Validate and manage phones, address, and emails in Data247.',
  }),
  databox: msg({
    id: 'plugin.description.databox',
    message: 'Create, search, and manage status in Databox.',
  }),
  databricks: msg({
    id: 'plugin.description.databricks',
    message: 'Validate and manage workspaces, databases, and messages in Databricks.',
  }),
  datadog: msg({
    id: 'plugin.description.datadog',
    message: 'Monitor and manage schedules, channels, and teams in Datadog.',
  }),
  dataforseo: msg({
    id: 'plugin.description.dataforseo',
    message: 'Create, search, and manage tasks, pages, and videos in Dataforseo.',
  }),
  datagma: msg({
    id: 'plugin.description.datagma',
    message: 'Find and enrich emails, phones, and companies in Datagma.',
  }),
  datarobot: msg({
    id: 'plugin.description.datarobot',
    message: 'Validate and manage jobs, users, and projects in DataRobot.',
  }),
  datascope: msg({
    id: 'plugin.description.datascope',
    message: 'Create, search, and manage forms, locations, and tasks in Datascope.',
  }),
  daytona: msg({
    id: 'plugin.description.daytona',
    message: 'Create, search, and manage sessions, users, and roles in Daytona.',
  }),
  deadline_funnel: msg({
    id: 'plugin.description.deadline_funnel',
    message: 'Generate and manage webhooks, accounts, and emails in Deadline Funnel.',
  }),
  deepgram: msg({
    id: 'plugin.description.deepgram',
    message: 'Search and retrieve projects in Deepgram.',
  }),
  deepimage: msg({
    id: 'plugin.description.deepimage',
    message: 'Create, search, and manage images, jobs, and accounts in DeepImage.',
  }),
  deepseek: msg({
    id: 'plugin.description.deepseek',
    message: 'Create, search, and manage messages and users in DeepSeek.',
  }),
  deepwiki_mcp: msg({
    id: 'plugin.description.deepwiki_mcp',
    message: 'Explore public repository documentation and ask codebase questions.',
  }),
  delighted: msg({
    id: 'plugin.description.delighted',
    message: 'Create, search, and manage emails in Delighted.',
  }),
  demio: msg({
    id: 'plugin.description.demio',
    message: 'Create, search, and manage events in Demio.',
  }),
  deployhq: msg({
    id: 'plugin.description.deployhq',
    message: 'Create, search, and manage projects, posts, and repositories in DeployHQ.',
  }),
  desktime: msg({
    id: 'plugin.description.desktime',
    message: 'Create, search, and manage projects, tasks, and accounts in DeskTime.',
  }),
  detrack: msg({
    id: 'plugin.description.detrack',
    message: 'Create, search, and manage jobs and collections in Detrack.',
  }),
  devin_mcp: msg({
    id: 'plugin.description.devin_mcp',
    message: 'Explore repository documentation and analyze public or private codebases.',
  }),
  devto: msg({
    id: 'plugin.description.devto',
    message: 'Create, search, and manage users, articles, and comments in DEV Community.',
  }),
  dialmycalls: msg({
    id: 'plugin.description.dialmycalls',
    message: 'Create, search, and manage accounts, contacts, and groups in Dialmycalls.',
  }),
  dialpad: msg({
    id: 'plugin.description.dialpad',
    message: 'Validate and manage users, subscriptions, and phones in Dialpad.',
  }),
  dictionary_api: msg({
    id: 'plugin.description.dictionary_api',
    message: 'Search and retrieve education workflows in Dictionary Api.',
  }),
  diffbot: msg({
    id: 'plugin.description.diffbot',
    message: 'Search and extract jobs, status, and accounts in Diffbot.',
  }),
  digicert: msg({
    id: 'plugin.description.digicert',
    message: 'Validate and manage accounts, certificates, and users in Digicert.',
  }),
  digital_ocean: msg({
    id: 'plugin.description.digital_ocean',
    message: 'Create, search, and manage records, databases, and images in DigitalOcean.',
  }),
  discord: msg({
    id: 'plugin.description.discord',
    message: 'Send messages, manage servers, channels, members, and permissions.',
  }),
  discordbot: msg({
    id: 'plugin.description.discordbot',
    message: 'Send messages and manage Discord servers, channels, and members.',
  }),
  dnsfilter: msg({
    id: 'plugin.description.dnsfilter',
    message: 'Validate and manage users, address, and ips in Dnsfilter.',
  }),
  dock_certs: msg({
    id: 'plugin.description.dock_certs',
    message: 'Validate and manage webhooks and credentials in Dock Certs.',
  }),
  docker_hub: msg({
    id: 'plugin.description.docker_hub',
    message: 'Create, search, and manage teams, members, and repositories in Docker Hub.',
  }),
  docmosis: msg({
    id: 'plugin.description.docmosis',
    message: 'Create, search, and manage images and status in Docmosis.',
  }),
  docnify: msg({
    id: 'plugin.description.docnify',
    message: 'Create, search, and manage documents in Docnify.',
  }),
  docparser: msg({
    id: 'plugin.description.docparser',
    message: 'Search and retrieve documents in Docparser.',
  }),
  docraptor: msg({
    id: 'plugin.description.docraptor',
    message: 'Create, search, and manage documents and status in DocRaptor.',
  }),
  docsautomator: msg({
    id: 'plugin.description.docsautomator',
    message: 'Create, search, and manage emails in Docsautomator.',
  }),
  docsbot_ai: msg({
    id: 'plugin.description.docsbot_ai',
    message: 'Create, search, and manage webhooks, conversations, and leads in DocsBot AI.',
  }),
  docsumo: msg({
    id: 'plugin.description.docsumo',
    message: 'Create, search, and manage documents, tables, and folders in Docsumo.',
  }),
  docugenerate: msg({
    id: 'plugin.description.docugenerate',
    message: 'Generate and manage documents in Docugenerate.',
  }),
  documenso: msg({
    id: 'plugin.description.documenso',
    message: 'Create, search, and manage documents, attachments, and folders in Documenso.',
  }),
  documint: msg({
    id: 'plugin.description.documint',
    message: 'Create, search, and manage documents in Documint.',
  }),
  docupilot: msg({
    id: 'plugin.description.docupilot',
    message: 'Create, search, and manage folders and users in Docupilot.',
  }),
  docupost: msg({
    id: 'plugin.description.docupost',
    message: 'Create, search, and manage documents workflows in Docupost.',
  }),
  docuseal: msg({
    id: 'plugin.description.docuseal',
    message: 'Create, search, and manage signatures workflows and documents workflows in DocuSeal.',
  }),
  docusign: msg({
    id: 'plugin.description.docusign',
    message: 'Create, send, track, and manage documents and signatures.',
  }),
  doppler: msg({
    id: 'plugin.description.doppler',
    message: 'Create, search, and manage projects, webhooks, and activities in Doppler.',
  }),
  doppler_marketing_automation: msg({
    id: 'plugin.description.doppler_marketing_automation',
    message:
      'Create, search, and manage campaigns, accounts, and contents in Doppler Marketing Automation.',
  }),
  doppler_secretops: msg({
    id: 'plugin.description.doppler_secretops',
    message: 'Create, search, and manage projects, activities, and members in Doppler SecretOps.',
  }),
  dotsimple: msg({
    id: 'plugin.description.dotsimple',
    message: 'Create, search, and manage files in Dotsimple.',
  }),
  dovetail: msg({
    id: 'plugin.description.dovetail',
    message: 'Create, search, and manage notes, files, and channels in Dovetail.',
  }),
  dpd2: msg({
    id: 'plugin.description.dpd2',
    message: 'Validate and manage ecommerce workflows in Dpd2.',
  }),
  draftable: msg({
    id: 'plugin.description.draftable',
    message: 'Search and retrieve documents workflows and developer tools workflows in Draftable.',
  }),
  dreamstudio: msg({
    id: 'plugin.description.dreamstudio',
    message: 'Generate and manage images, users, and accounts in Dreamstudio.',
  }),
  dripcel: msg({
    id: 'plugin.description.dripcel',
    message: 'Create, search, and manage contacts, emails, and posts in Dripcel.',
  }),
  dromo: msg({
    id: 'plugin.description.dromo',
    message: 'Create, search, and manage files in Dromo.',
  }),
  dropbox: msg({
    id: 'plugin.description.dropbox',
    message: 'Search, upload, organize, share, and manage cloud files.',
  }),
  dropbox_sign: msg({
    id: 'plugin.description.dropbox_sign',
    message: 'Validate and manage requests, accounts, and teams in Dropbox Sign.',
  }),
  dropcontact: msg({
    id: 'plugin.description.dropcontact',
    message: 'Find and enrich webhooks and subscriptions in Dropcontact.',
  }),
  dub: msg({
    id: 'plugin.description.dub',
    message: 'Create, search, and manage workspaces in Dub.',
  }),
  dungeon_fighter_online: msg({
    id: 'plugin.description.dungeon_fighter_online',
    message: 'Create, search, and manage status and jobs in Dungeon Fighter Online.',
  }),
  dynamics365: msg({
    id: 'plugin.description.dynamics365',
    message: 'Create, search, and manage invoices, leads, and orders in Dynamics 365.',
  }),
  dynapictures: msg({
    id: 'plugin.description.dynapictures',
    message: 'Create, search, and manage workspaces, assets, and webhooks in Dynapictures.',
  }),
  e2b: msg({
    id: 'plugin.description.e2b',
    message: 'Create, search, and manage webhooks, posts, and status in E2b.',
  }),
  eagle_doc: msg({
    id: 'plugin.description.eagle_doc',
    message: 'Create and manage invoices, requests, and tasks in Eagle doc.',
  }),
  echtpost: msg({
    id: 'plugin.description.echtpost',
    message:
      'Search and retrieve documents workflows and security & identity tools workflows in Echtpost.',
  }),
  ecologi: msg({
    id: 'plugin.description.ecologi',
    message: 'Search and retrieve users in Ecologi.',
  }),
  egnyte: msg({
    id: 'plugin.description.egnyte',
    message: 'Create, search, and manage files, groups, and folders in Egnyte.',
  }),
  elasticsearch: msg({
    id: 'plugin.description.elasticsearch',
    message: 'Search and retrieve databases workflows and analytics workflows in Elasticsearch.',
  }),
  elevenlabs: msg({
    id: 'plugin.description.elevenlabs',
    message: 'Generate speech, clone voices, and create audio content.',
  }),
  elevenreader: msg({
    id: 'plugin.description.elevenreader',
    message: 'Generate and manage conversations, documents, and files in Elevenreader.',
  }),
  elorus: msg({
    id: 'plugin.description.elorus',
    message: 'Create, search, and manage emails, invoices, and contacts in Elorus.',
  }),
  emailable: msg({
    id: 'plugin.description.emailable',
    message: 'Validate and manage accounts, emails, and status in Emailable.',
  }),
  emaillistverify: msg({
    id: 'plugin.description.emaillistverify',
    message: 'Validate and manage emails, contacts, and files in Emaillistverify.',
  }),
  emailoctopus: msg({
    id: 'plugin.description.emailoctopus',
    message: 'Create, search, and manage contacts in EmailOctopus.',
  }),
  emelia: msg({
    id: 'plugin.description.emelia',
    message: 'Validate and manage campaigns, contacts, and emails in Emelia.',
  }),
  encodian: msg({
    id: 'plugin.description.encodian',
    message: 'Validate and manage images, status, and files in Encodian.',
  }),
  endorsal: msg({
    id: 'plugin.description.endorsal',
    message: 'Create, search, and manage contacts, campaigns, and requests in Endorsal.',
  }),
  engage: msg({
    id: 'plugin.description.engage',
    message: 'Create, search, and manage users, accounts, and customers in Engage.',
  }),
  enginemailer: msg({
    id: 'plugin.description.enginemailer',
    message: 'Create, search, and manage campaigns, posts, and status in Enginemailer.',
  }),
  enigma: msg({
    id: 'plugin.description.enigma',
    message: 'Validate and manage accounts and tasks in Enigma.',
  }),
  entelligence: msg({
    id: 'plugin.description.entelligence',
    message: 'Create and manage repositories in Entelligence.',
  }),
  eodhd_apis: msg({
    id: 'plugin.description.eodhd_apis',
    message: 'Search and retrieve users in EODHD APIs.',
  }),
  epic_games: msg({
    id: 'plugin.description.epic_games',
    message: 'Create, search, and manage events and sessions in Epic Games.',
  }),
  erpnext: msg({
    id: 'plugin.description.erpnext',
    message: 'Create, search, and manage documents, users, and workflows in Erpnext.',
  }),
  esignatures_io: msg({
    id: 'plugin.description.esignatures_io',
    message: 'Generate and manage signatures workflows and documents workflows in eSignatures.io.',
  }),
  espocrm: msg({
    id: 'plugin.description.espocrm',
    message: 'Search and retrieve users in Espocrm.',
  }),
  esputnik: msg({
    id: 'plugin.description.esputnik',
    message: 'Generate and manage messages, contacts, and emails in Esputnik.',
  }),
  etermin: msg({
    id: 'plugin.description.etermin',
    message: 'Create, search, and manage calendars, appointments, and contacts in Etermin.',
  }),
  evenium: msg({
    id: 'plugin.description.evenium',
    message: 'Create, search, and manage contacts in Evenium.',
  }),
  eventbrite: msg({
    id: 'plugin.description.eventbrite',
    message: 'Create, search, and manage events, tickets, and groups in Eventbrite.',
  }),
  eventee: msg({
    id: 'plugin.description.eventee',
    message: 'Create, search, and manage contents in Eventee.',
  }),
  eventzilla: msg({
    id: 'plugin.description.eventzilla',
    message: 'Search and retrieve events, orders, and users in Eventzilla.',
  }),
  everhour: msg({
    id: 'plugin.description.everhour',
    message: 'Create, search, and manage projects, users, and webhooks in Everhour.',
  }),
  eversign: msg({
    id: 'plugin.description.eversign',
    message: 'Create, search, and manage documents, jobs, and status in Eversign.',
  }),
  exa: msg({
    id: 'plugin.description.exa',
    message: 'Search the web, find similar pages, and extract content.',
  }),
  excel: msg({
    id: 'plugin.description.excel',
    message: 'Create, search, and manage tables and sessions in Excel.',
  }),
  exist: msg({
    id: 'plugin.description.exist',
    message: 'Search and retrieve users and releases in Exist.',
  }),
  expofp: msg({
    id: 'plugin.description.expofp',
    message: 'Create, search, and manage sessions in Expofp.',
  }),
  extracta_ai: msg({
    id: 'plugin.description.extracta_ai',
    message:
      'Create, search, and manage ai document extraction workflows and documents workflows in Extracta.ai.',
  }),
  facebook: msg({
    id: 'plugin.description.facebook',
    message: 'Create, search, and manage posts, pages, and comments in Facebook.',
  }),
  faceup: msg({
    id: 'plugin.description.faceup',
    message:
      'Search and retrieve customer support workflows and forms & surveys workflows in Faceup.',
  }),
  fal_ai: msg({
    id: 'plugin.description.fal_ai',
    message: 'Create, search, and manage jobs, requests, and status in Fal.ai.',
  }),
  faraday: msg({
    id: 'plugin.description.faraday',
    message: 'Create, search, and manage accounts, webhooks, and endpoints in Faraday.',
  }),
  fathom: msg({
    id: 'plugin.description.fathom',
    message: 'Create, search, and manage webhooks and teams in Fathom.',
  }),
  feathery: msg({
    id: 'plugin.description.feathery',
    message: 'Generate and manage forms, users, and accounts in Feathery.',
  }),
  felt: msg({
    id: 'plugin.description.felt',
    message: 'Create, search, and manage maps, projects, and users in Felt.',
  }),
  fibery: msg({
    id: 'plugin.description.fibery',
    message: 'Validate and manage posts, files, and users in Fibery.',
  }),
  fidel_api: msg({
    id: 'plugin.description.fidel_api',
    message: 'Create, search, and manage locations, webhooks, and requests in Fidel API.',
  }),
  figma: msg({
    id: 'plugin.description.figma',
    message: 'Access files, comments, components, projects, and design metadata.',
  }),
  files_com: msg({
    id: 'plugin.description.files_com',
    message: 'Create, search, and manage file management & storage workflows in Files.com.',
  }),
  fillout_forms: msg({
    id: 'plugin.description.fillout_forms',
    message: 'Create, search, and manage databases, records, and tables in Fillout Forms.',
  }),
  finage: msg({
    id: 'plugin.description.finage',
    message: 'Search and retrieve companies and status in Finage.',
  }),
  findymail: msg({
    id: 'plugin.description.findymail',
    message: 'Validate and manage emails, contacts, and status in Findymail.',
  }),
  finerworks: msg({
    id: 'plugin.description.finerworks',
    message: 'Validate and manage files, orders, and status in Finerworks.',
  }),
  fingertip: msg({
    id: 'plugin.description.fingertip',
    message: 'Create, search, and manage sites, pages, and invoices in Fingertip.',
  }),
  finmei: msg({
    id: 'plugin.description.finmei',
    message: 'Create, search, and manage invoices, products, and customers in Finmei.',
  }),
  fireberry: msg({
    id: 'plugin.description.fireberry',
    message: 'Create, search, and manage orders, phones, and activities in Fireberry.',
  }),
  firecrawl: msg({
    id: 'plugin.description.firecrawl',
    message: 'Scrape, crawl, search, and extract structured content from websites.',
  }),
  fireflies: msg({
    id: 'plugin.description.fireflies',
    message: 'Search meeting transcripts, summaries, speakers, and conversation insights.',
  }),
  firmao: msg({
    id: 'plugin.description.firmao',
    message: 'Create, search, and manage invoices, companies, and contacts in Firmao.',
  }),
  fixer: msg({
    id: 'plugin.description.fixer',
    message: 'Search and retrieve developer tools workflows in Fixer.',
  }),
  fixer_io: msg({
    id: 'plugin.description.fixer_io',
    message: 'Search and retrieve developer tools workflows in Fixer.io.',
  }),
  flexisign: msg({
    id: 'plugin.description.flexisign',
    message: 'Search and retrieve signatures workflows and documents workflows in Flexisign.',
  }),
  flowiseai: msg({
    id: 'plugin.description.flowiseai',
    message: 'Create, search, and manage documents, files, and leads in Flowiseai.',
  }),
  flutterwave: msg({
    id: 'plugin.description.flutterwave',
    message: 'Validate and manage payments, accounts, and transactions in Flutterwave.',
  }),
  fluxguard: msg({
    id: 'plugin.description.fluxguard',
    message: 'Create, search, and manage webhooks, pages, and sites in Fluxguard.',
  }),
  fly: msg({
    id: 'plugin.description.fly',
    message: 'Validate and manage certificates, images, and jobs in Fly.',
  }),
  folk: msg({
    id: 'plugin.description.folk',
    message: 'Create, search, and manage companies, notes, and users in Folk.',
  }),
  follow_up_boss: msg({
    id: 'plugin.description.follow_up_boss',
    message: 'Create, search, and manage appointments, deals, and messages in Follow Up Boss.',
  }),
  fomo: msg({
    id: 'plugin.description.fomo',
    message: 'Create, search, and manage events in Fomo.',
  }),
  forcemanager: msg({
    id: 'plugin.description.forcemanager',
    message: 'Create, search, and manage orders, activities, and companies in Forcemanager.',
  }),
  formbricks: msg({
    id: 'plugin.description.formbricks',
    message: 'Create, search, and manage contacts, webhooks, and files in Formbricks.',
  }),
  formcarry: msg({
    id: 'plugin.description.formcarry',
    message: 'Validate and manage forms in Formcarry.',
  }),
  formdesk: msg({
    id: 'plugin.description.formdesk',
    message: 'Create, search, and manage forms in Formdesk.',
  }),
  formsite: msg({
    id: 'plugin.description.formsite',
    message: 'Search and retrieve forms in Formsite.',
  }),
  foursquare: msg({
    id: 'plugin.description.foursquare',
    message: 'Validate and manage credentials and requests in Foursquare.',
  }),
  fraudlabs_pro: msg({
    id: 'plugin.description.fraudlabs_pro',
    message: 'Create, search, and manage orders, accounts, and status in FraudLabs Pro.',
  }),
  freeagent: msg({
    id: 'plugin.description.freeagent',
    message: 'Create, search, and manage companies, invoices, and notes in Freeagent.',
  }),
  freshbooks: msg({
    id: 'plugin.description.freshbooks',
    message: 'Create, search, and manage webhooks and users in FreshBooks.',
  }),
  freshdesk: msg({
    id: 'plugin.description.freshdesk',
    message: 'Manage tickets, contacts, agents, conversations, and support workflows.',
  }),
  freshservice: msg({
    id: 'plugin.description.freshservice',
    message: 'Create, search, and manage forms, releases, and tickets in Freshservice.',
  }),
  fullenrich: msg({
    id: 'plugin.description.fullenrich',
    message: 'Validate and manage emails, companies, and contacts in Fullenrich.',
  }),
  gagelist: msg({
    id: 'plugin.description.gagelist',
    message: 'Generate and manage records, accounts, and attachments in Gagelist.',
  }),
  gamma: msg({
    id: 'plugin.description.gamma',
    message: 'Generate and manage files in Gamma.',
  }),
  gan_ai: msg({
    id: 'plugin.description.gan_ai',
    message: 'Search and retrieve videos in Gan.AI.',
  }),
  gatherup: msg({
    id: 'plugin.description.gatherup',
    message: 'Create, search, and manage customers and users in Gatherup.',
  }),
  gemini: msg({
    id: 'plugin.description.gemini',
    message: 'Generate and manage contents, images, and videos in Gemini.',
  }),
  gender_api: msg({
    id: 'plugin.description.gender_api',
    message: 'Search and retrieve address and emails in Gender API.',
  }),
  genderapi_io: msg({
    id: 'plugin.description.genderapi_io',
    message: 'Search and retrieve address and emails in GenderAPI.io.',
  }),
  genderize: msg({
    id: 'plugin.description.genderize',
    message: 'Access and manage developer tools workflows and analytics workflows in Genderize.',
  }),
  geoapify: msg({
    id: 'plugin.description.geoapify',
    message: 'Create, search, and manage maps, jobs, and address in Geoapify.',
  }),
  geocodio: msg({
    id: 'plugin.description.geocodio',
    message: 'Create, search, and manage developer tools workflows in Geocodio.',
  }),
  geokeo: msg({
    id: 'plugin.description.geokeo',
    message: 'Convert addresses to coordinates and reverse geocode locations.',
  }),
  getform: msg({
    id: 'plugin.description.getform',
    message: 'Search and retrieve forms in Getform.',
  }),
  getprospect: msg({
    id: 'plugin.description.getprospect',
    message: 'Validate and manage companies, contacts, and accounts in Getprospect.',
  }),
  gift_up: msg({
    id: 'plugin.description.gift_up',
    message: 'Create, search, and manage cards, orders, and groups in Gift Up.',
  }),
  gigasheet: msg({
    id: 'plugin.description.gigasheet',
    message: 'Validate and manage posts, files, and users in Gigasheet.',
  }),
  giphy: msg({
    id: 'plugin.description.giphy',
    message: 'Transcribe and translate contents in Giphy.',
  }),
  gist: msg({
    id: 'plugin.description.gist',
    message: 'Create, search, and manage comments and users in Gist.',
  }),
  gitea: msg({
    id: 'plugin.description.gitea',
    message: 'Search and retrieve attachments and repositories in Gitea.',
  }),
  github: msg({
    id: 'plugin.description.github',
    message: 'Manage repositories, issues, pull requests, and development workflows.',
  }),
  gitlab: msg({
    id: 'plugin.description.gitlab',
    message: 'Validate and manage projects, groups, and issues in GitLab.',
  }),
  givebutter: msg({
    id: 'plugin.description.givebutter',
    message: 'Create, search, and manage contacts, campaigns, and webhooks in Givebutter.',
  }),
  gladia: msg({
    id: 'plugin.description.gladia',
    message: 'Create, search, and manage files, jobs, and sessions in Gladia.',
  }),
  gleap: msg({
    id: 'plugin.description.gleap',
    message: 'Generate and manage tickets, messages, and sessions in Gleap.',
  }),
  globalping: msg({
    id: 'plugin.description.globalping',
    message:
      'Create, search, and manage server monitoring workflows and developer tools workflows in Globalping.',
  }),
  gmail: msg({
    id: 'plugin.description.gmail',
    message: 'Draft, search, send, and organize emails and threads.',
  }),
  godial: msg({
    id: 'plugin.description.godial',
    message: 'Create, search, and manage contacts, teams, and tasks in Godial.',
  }),
  gong: msg({
    id: 'plugin.description.gong',
    message: 'Validate and manage meetings, users, and activities in Gong.',
  }),
  goodbits: msg({
    id: 'plugin.description.goodbits',
    message: 'Create, search, and manage status in Goodbits.',
  }),
  goody: msg({
    id: 'plugin.description.goody',
    message: 'Create, search, and manage orders, webhooks, and payments in Goody.',
  }),
  google_address_validation: msg({
    id: 'plugin.description.google_address_validation',
    message: 'Validate and manage address in Google Address Validation.',
  }),
  google_admin: msg({
    id: 'plugin.description.google_admin',
    message: 'Create, search, and manage users and groups in Google Admin.',
  }),
  google_analytics: msg({
    id: 'plugin.description.google_analytics',
    message: 'Validate and manage audiences, reports, and accounts in Google Analytics.',
  }),
  google_chat: msg({
    id: 'plugin.description.google_chat',
    message: 'Create, search, and manage messages, members, and attachments in Google Chat.',
  }),
  google_classroom: msg({
    id: 'plugin.description.google_classroom',
    message: 'Create, search, and manage courses, attachments, and users in Google Classroom.',
  }),
  google_cloud_vision: msg({
    id: 'plugin.description.google_cloud_vision',
    message: 'Create, search, and manage products, images, and locations in Google Cloud Vision.',
  }),
  google_maps: msg({
    id: 'plugin.description.google_maps',
    message: 'Search places, calculate routes, and retrieve location details.',
  }),
  google_search_console: msg({
    id: 'plugin.description.google_search_console',
    message: 'Create, search, and manage sites in Google Search Console.',
  }),
  googleads: msg({
    id: 'plugin.description.googleads',
    message: 'Create, search, and manage campaigns, ads, and groups in Google Ads.',
  }),
  googlebigquery: msg({
    id: 'plugin.description.googlebigquery',
    message: 'Query datasets, manage tables, jobs, models, and analytics resources.',
  }),
  googlecalendar: msg({
    id: 'plugin.description.googlecalendar',
    message: 'Create events, manage schedules, and coordinate calendar access.',
  }),
  googlecontacts: msg({
    id: 'plugin.description.googlecontacts',
    message: 'Create, search, and manage contacts and groups in Googlecontacts.',
  }),
  googledocs: msg({
    id: 'plugin.description.googledocs',
    message: 'Create, edit, format, and collaborate on documents.',
  }),
  googledrive: msg({
    id: 'plugin.description.googledrive',
    message: 'Search, upload, organize, share, and collaborate on files.',
  }),
  googleforms: msg({
    id: 'plugin.description.googleforms',
    message: 'Create, search, and manage forms in Googleforms.',
  }),
  googlemeet: msg({
    id: 'plugin.description.googlemeet',
    message: 'Create meetings, access recordings, transcripts, and participant data.',
  }),
  googlephotos: msg({
    id: 'plugin.description.googlephotos',
    message: 'Create, search, and manage images & design workflows in Google Photos.',
  }),
  googlesheets: msg({
    id: 'plugin.description.googlesheets',
    message: 'Read, update, format, and analyze collaborative spreadsheets.',
  }),
  googleslides: msg({
    id: 'plugin.description.googleslides',
    message: 'Create, search, and manage pages in Google Slides.',
  }),
  googlesuper: msg({
    id: 'plugin.description.googlesuper',
    message: 'Validate and manage files, tasks, and calendars in Google Super.',
  }),
  googletasks: msg({
    id: 'plugin.description.googletasks',
    message: 'Create, update, organize, and complete task lists.',
  }),
  gorgias: msg({
    id: 'plugin.description.gorgias',
    message: 'Create, search, and manage tickets, customers, and accounts in Gorgias.',
  }),
  gosquared: msg({
    id: 'plugin.description.gosquared',
    message: 'Create, search, and manage accounts, posts, and campaigns in Gosquared.',
  }),
  grafana: msg({
    id: 'plugin.description.grafana',
    message: 'Create, search, and manage posts and status in Grafana.',
  }),
  grafbase: msg({
    id: 'plugin.description.grafbase',
    message: 'Create, search, and manage teams and roles in Grafbase.',
  }),
  granola_mcp: msg({
    id: 'plugin.description.granola_mcp',
    message: 'Search and retrieve meetings in Granola MCP.',
  }),
  graphhopper: msg({
    id: 'plugin.description.graphhopper',
    message: 'Create, search, and manage posts, files, and jobs in Graphhopper.',
  }),
  greenhouse: msg({
    id: 'plugin.description.greenhouse',
    message: 'Create, search, and manage jobs, users, and notes in Greenhouse.',
  }),
  griptape: msg({
    id: 'plugin.description.griptape',
    message: 'Create, search, and manage jobs, assets, and messages in Griptape.',
  }),
  grist: msg({
    id: 'plugin.description.grist',
    message: 'Create, search, and manage attachments, documents, and tables in Grist.',
  }),
  groqcloud: msg({
    id: 'plugin.description.groqcloud',
    message:
      'Create, search, and manage ai models workflows and artificial intelligence workflows in GroqCloud.',
  }),
  gtmetrix: msg({
    id: 'plugin.description.gtmetrix',
    message: 'Create, search, and manage pages, reports, and locations in GTmetrix.',
  }),
  gumroad: msg({
    id: 'plugin.description.gumroad',
    message: 'Validate and manage users in Gumroad.',
  }),
  gusto: msg({
    id: 'plugin.description.gusto',
    message: 'Create, search, and manage companies, address, and payments in Gusto.',
  }),
  habitica: msg({
    id: 'plugin.description.habitica',
    message: 'Validate and manage tasks, groups, and users in Habitica.',
  }),
  hackernews: msg({
    id: 'plugin.description.hackernews',
    message: 'Browse stories, comments, users, and community activity.',
  }),
  hackerrank_work: msg({
    id: 'plugin.description.hackerrank_work',
    message: 'Search and retrieve developer tools workflows in HackerRank Work.',
  }),
  handwrytten: msg({
    id: 'plugin.description.handwrytten',
    message: 'Create, search, and manage users, address, and cards in Handwrytten.',
  }),
  happy_scribe: msg({
    id: 'plugin.description.happy_scribe',
    message: 'Create, search, and manage orders, tasks, and accounts in Happy Scribe.',
  }),
  harvest: msg({
    id: 'plugin.description.harvest',
    message: 'Create, search, and manage invoices, messages, and projects in Harvest.',
  }),
  hashnode: msg({
    id: 'plugin.description.hashnode',
    message: 'Validate and manage projects, posts, and comments in Hashnode.',
  }),
  headout: msg({
    id: 'plugin.description.headout',
    message: 'Search and retrieve products in Headout.',
  }),
  heartbeat: msg({
    id: 'plugin.description.heartbeat',
    message: 'Search and retrieve users and groups in Heartbeat.',
  }),
  helloleads: msg({
    id: 'plugin.description.helloleads',
    message: 'Create, search, and manage leads in Helloleads.',
  }),
  help_scout: msg({
    id: 'plugin.description.help_scout',
    message: 'Create, search, and manage customers, reports, and users in Help Scout.',
  }),
  helpdesk: msg({
    id: 'plugin.description.helpdesk',
    message: 'Create, search, and manage emails in Helpdesk.',
  }),
  helpwise: msg({
    id: 'plugin.description.helpwise',
    message: 'Create, search, and manage contacts, notes, and teams in Helpwise.',
  }),
  here: msg({
    id: 'plugin.description.here',
    message: 'Create, search, and manage maps, status, and images in Here.',
  }),
  hex: msg({
    id: 'plugin.description.hex',
    message: 'Create, search, and manage projects, groups, and collections in Hex.',
  }),
  heygen: msg({
    id: 'plugin.description.heygen',
    message: 'Generate avatar videos, voices, translations, and media assets.',
  }),
  heyreach: msg({
    id: 'plugin.description.heyreach',
    message: 'Create, search, and manage webhooks and leads in Heyreach.',
  }),
  heyy: msg({
    id: 'plugin.description.heyy',
    message: 'Create, search, and manage webhooks, contacts, and messages in Heyy.',
  }),
  heyzine: msg({
    id: 'plugin.description.heyzine',
    message:
      'Create, search, and manage documents workflows and content & files workflows in Heyzine.',
  }),
  highergov: msg({
    id: 'plugin.description.highergov',
    message:
      'Search and retrieve business intelligence workflows and analytics workflows in Highergov.',
  }),
  highlevel: msg({
    id: 'plugin.description.highlevel',
    message: 'Validate and manage contacts, products, and calendars in Highlevel.',
  }),
  honeybadger: msg({
    id: 'plugin.description.honeybadger',
    message: 'Create, search, and manage reports, events, and files in Honeybadger.',
  }),
  honeyhive: msg({
    id: 'plugin.description.honeyhive',
    message: 'Create, search, and manage events, sessions, and projects in Honeyhive.',
  }),
  hookdeck: msg({
    id: 'plugin.description.hookdeck',
    message: 'Generate and manage events, issues, and requests in Hookdeck.',
  }),
  hostinger: msg({
    id: 'plugin.description.hostinger',
    message: 'Validate and manage payments in Hostinger.',
  }),
  hotspotsystem: msg({
    id: 'plugin.description.hotspotsystem',
    message: 'Generate and manage locations in Hotspotsystem.',
  }),
  html_to_image: msg({
    id: 'plugin.description.html_to_image',
    message: 'Search and retrieve images in HTML to Image.',
  }),
  hub_planner: msg({
    id: 'plugin.description.hub_planner',
    message: 'Create, search, and manage projects, bookings, and groups in Hub Planner.',
  }),
  hubspot: msg({
    id: 'plugin.description.hubspot',
    message: 'Manage contacts, companies, deals, tickets, and marketing workflows.',
  }),
  hugging_face: msg({
    id: 'plugin.description.hugging_face',
    message: 'Generate and manage branchs, comments, and requests in Hugging Face.',
  }),
  humanitix: msg({
    id: 'plugin.description.humanitix',
    message: 'Search and retrieve events in Humanitix.',
  }),
  humanloop: msg({
    id: 'plugin.description.humanloop',
    message: 'Create, search, and manage projects in Humanloop.',
  }),
  hunter: msg({
    id: 'plugin.description.hunter',
    message: 'Create, search, and manage leads, emails, and accounts in Hunter.',
  }),
  hypeauditor: msg({
    id: 'plugin.description.hypeauditor',
    message: 'Search and retrieve reports and accounts in Hypeauditor.',
  }),
  hyperbrowser: msg({
    id: 'plugin.description.hyperbrowser',
    message: 'Search and extract tasks, jobs, and status in Hyperbrowser.',
  }),
  hyperise: msg({
    id: 'plugin.description.hyperise',
    message: 'Create, search, and manage accounts, images, and users in Hyperise.',
  }),
  hystruct: msg({
    id: 'plugin.description.hystruct',
    message:
      'Search and retrieve ai web scraping workflows and developer tools workflows in Hystruct.',
  }),
  ibm_x_force_exchange: msg({
    id: 'plugin.description.ibm_x_force_exchange',
    message: 'Search and retrieve posts in IBM X-Force Exchange.',
  }),
  icypeas: msg({
    id: 'plugin.description.icypeas',
    message: 'Validate and manage emails, companies, and subscriptions in Icypeas.',
  }),
  identitycheck: msg({
    id: 'plugin.description.identitycheck',
    message: 'Create, search, and manage endpoints, contents, and documents in Identitycheck.',
  }),
  ignisign: msg({
    id: 'plugin.description.ignisign',
    message: 'Create, search, and manage documents, requests, and contents in Ignisign.',
  }),
  imagekit_io: msg({
    id: 'plugin.description.imagekit_io',
    message: 'Create, search, and manage files, folders, and status in ImageKit.',
  }),
  imagior: msg({
    id: 'plugin.description.imagior',
    message: 'Search and retrieve accounts in Imagior.',
  }),
  imejis_io: msg({
    id: 'plugin.description.imejis_io',
    message:
      'Search and retrieve images & design workflows and developer tools workflows in Imejis.io.',
  }),
  imgbb: msg({
    id: 'plugin.description.imgbb',
    message: 'Create, search, and manage images in ImgBB.',
  }),
  imgix: msg({
    id: 'plugin.description.imgix',
    message: 'Create, search, and manage sessions, assets, and status in Imgix.',
  }),
  incident_io: msg({
    id: 'plugin.description.incident_io',
    message: 'Create, search, and manage incidents, alerts, and status in incident.io.',
  }),
  influxdb_cloud: msg({
    id: 'plugin.description.influxdb_cloud',
    message: 'Generate and manage users in InfluxDB Cloud.',
  }),
  insighto_ai: msg({
    id: 'plugin.description.insighto_ai',
    message: 'Create, search, and manage contacts, users, and forms in Insighto.ai.',
  }),
  instacart: msg({
    id: 'plugin.description.instacart',
    message: 'Create, search, and manage pages in Instacart.',
  }),
  instagram: msg({
    id: 'plugin.description.instagram',
    message: 'Create, search, and manage users, posts, and comments in Instagram.',
  }),
  instantly: msg({
    id: 'plugin.description.instantly',
    message: 'Validate and manage leads, campaigns, and webhooks in Instantly.',
  }),
  intelliprint: msg({
    id: 'plugin.description.intelliprint',
    message: 'Create, search, and manage jobs in Intelliprint.',
  }),
  intercom: msg({
    id: 'plugin.description.intercom',
    message: 'Create, search, and manage contacts, tickets, and conversations in Intercom.',
  }),
  interzoid: msg({
    id: 'plugin.description.interzoid',
    message: 'Transcribe and translate address, companies, and emails in Interzoid.',
  }),
  ip2location: msg({
    id: 'plugin.description.ip2location',
    message: 'Search and retrieve ips and proxies in Ip2Location.',
  }),
  ip2location_io: msg({
    id: 'plugin.description.ip2location_io',
    message: 'Search and retrieve ips in IP2Location.io.',
  }),
  ip2proxy: msg({
    id: 'plugin.description.ip2proxy',
    message: 'Search and retrieve proxies in Ip2Proxy.',
  }),
  ip2whois: msg({
    id: 'plugin.description.ip2whois',
    message:
      'Search and retrieve security & identity tools workflows and it operations workflows in Ip2Whois.',
  }),
  ipdata_co: msg({
    id: 'plugin.description.ipdata_co',
    message: 'Search and retrieve ips and companies in Ipdata.co.',
  }),
  ipinfo_io: msg({
    id: 'plugin.description.ipinfo_io',
    message: 'Search and retrieve ips, companies, and contacts in Ipinfo.io.',
  }),
  iqair_airvisual: msg({
    id: 'plugin.description.iqair_airvisual',
    message: 'Search and retrieve developer tools workflows in Iqair Airvisual.',
  }),
  iterable: msg({
    id: 'plugin.description.iterable',
    message: 'Validate and manage users, campaigns, and emails in Iterable.',
  }),
  jigsawstack: msg({
    id: 'plugin.description.jigsawstack',
    message: 'Search and extract contents and images in Jigsawstack.',
  }),
  jira: msg({
    id: 'plugin.description.jira',
    message: 'Create, search, and manage issues, projects, users, and workflows.',
  }),
  jobnimbus: msg({
    id: 'plugin.description.jobnimbus',
    message: 'Create, search, and manage contacts, tasks, and accounts in JobNimbus.',
  }),
  jotform: msg({
    id: 'plugin.description.jotform',
    message: 'Create, search, and manage users and forms in Jotform.',
  }),
  jumpcloud: msg({
    id: 'plugin.description.jumpcloud',
    message: 'Create and manage roles in JumpCloud.',
  }),
  junglescout: msg({
    id: 'plugin.description.junglescout',
    message: 'Search and retrieve keywords, databases, and products in Jungle Scout.',
  }),
  kadoa: msg({
    id: 'plugin.description.kadoa',
    message: 'Create, search, and manage workflows, posts, and channels in Kadoa.',
  }),
  kaggle: msg({
    id: 'plugin.description.kaggle',
    message: 'Generate and manage files and status in Kaggle.',
  }),
  kaleido: msg({
    id: 'plugin.description.kaleido',
    message: 'Create, search, and manage roles, accounts, and events in Kaleido.',
  }),
  kanbanize: msg({
    id: 'plugin.description.kanbanize',
    message: 'Create, search, and manage boards, cards, and users in Kanbanize.',
  }),
  keen_io: msg({
    id: 'plugin.description.keen_io',
    message: 'Search and retrieve collections and events in Keen.io.',
  }),
  keyword: msg({
    id: 'plugin.description.keyword',
    message: 'Create, search, and manage keywords, projects, and users in Keyword.',
  }),
  kibana: msg({
    id: 'plugin.description.kibana',
    message: 'Create, search, and manage posts, status, and alerts in Kibana.',
  }),
  kickbox: msg({
    id: 'plugin.description.kickbox',
    message: 'Search and retrieve email workflows and developer tools workflows in Kickbox.',
  }),
  kieai: msg({
    id: 'plugin.description.kieai',
    message: 'Generate and manage videos, images, and tasks in Kieai.',
  }),
  kit: msg({
    id: 'plugin.description.kit',
    message: 'Create, search, and manage emails, accounts, and forms in Kit.',
  }),
  klaviyo: msg({
    id: 'plugin.description.klaviyo',
    message: 'Manage profiles, campaigns, events, lists, and marketing workflows.',
  }),
  klazify: msg({
    id: 'plugin.description.klazify',
    message: 'Search and retrieve companies in Klazify.',
  }),
  klipfolio: msg({
    id: 'plugin.description.klipfolio',
    message: 'Create, search, and manage users, roles, and groups in Klipfolio.',
  }),
  knack: msg({
    id: 'plugin.description.knack',
    message: 'Create, search, and manage records, files, and images in Knack.',
  }),
  ko_fi: msg({
    id: 'plugin.description.ko_fi',
    message: 'Access and manage payments, posts, and webhooks in Ko-fi.',
  }),
  kommo: msg({
    id: 'plugin.description.kommo',
    message: 'Create, search, and manage companies, contacts, and leads in Kommo.',
  }),
  kontent_ai: msg({
    id: 'plugin.description.kontent_ai',
    message: 'Search and retrieve contents in Kontent.ai.',
  }),
  kraken_io: msg({
    id: 'plugin.description.kraken_io',
    message: 'Search and retrieve images, status, and users in Kraken.io.',
  }),
  l2s: msg({
    id: 'plugin.description.l2s',
    message: 'Search and retrieve users in L2s.',
  }),
  labs64_netlicensing: msg({
    id: 'plugin.description.labs64_netlicensing',
    message: 'Search and retrieve products in Labs64 NetLicensing.',
  }),
  lagrowthmachine: msg({
    id: 'plugin.description.lagrowthmachine',
    message: 'Create, search, and manage leads, webhooks, and audiences in La Growth Machine.',
  }),
  landbot: msg({
    id: 'plugin.description.landbot',
    message: 'Create, search, and manage messages and status in Landbot.',
  }),
  langbase: msg({
    id: 'plugin.description.langbase',
    message: 'Create, search, and manage messages, contents, and documents in Langbase.',
  }),
  laposta: msg({
    id: 'plugin.description.laposta',
    message: 'Create, search, and manage members, webhooks, and campaigns in Laposta.',
  }),
  launch_darkly: msg({
    id: 'plugin.description.launch_darkly',
    message: 'Generate and manage releases, requests, and workflows in LaunchDarkly.',
  }),
  leadboxer: msg({
    id: 'plugin.description.leadboxer',
    message: 'Create, search, and manage leads, events, and posts in LeadBoxer.',
  }),
  leadfeeder: msg({
    id: 'plugin.description.leadfeeder',
    message: 'Search and retrieve accounts, companies, and ips in Leadfeeder.',
  }),
  leadiq: msg({
    id: 'plugin.description.leadiq',
    message: 'Search and retrieve accounts, companies, and contacts in LeadIQ.',
  }),
  leadoku: msg({
    id: 'plugin.description.leadoku',
    message: 'Search and retrieve sales & crm workflows and crm workflows in Leadoku.',
  }),
  leexi: msg({
    id: 'plugin.description.leexi',
    message: 'Create, search, and manage meetings, events, and requests in Leexi.',
  }),
  leiga: msg({
    id: 'plugin.description.leiga',
    message: 'Create, search, and manage projects, issues, and files in Leiga.',
  }),
  lemlist: msg({
    id: 'plugin.description.lemlist',
    message: 'Create, search, and manage posts, campaigns, and leads in Lemlist.',
  }),
  lemon_squeezy: msg({
    id: 'plugin.description.lemon_squeezy',
    message: 'Validate and manage webhooks, customers, and subscriptions in Lemon Squeezy.',
  }),
  lessonspace: msg({
    id: 'plugin.description.lessonspace',
    message: 'Create, search, and manage sessions in Lessonspace.',
  }),
  lever: msg({
    id: 'plugin.description.lever',
    message: 'Create, search, and manage forms, users, and notes in Lever.',
  }),
  leverly: msg({
    id: 'plugin.description.leverly',
    message:
      'Create, search, and manage sales & crm workflows and marketing automation workflows in Leverly.',
  }),
  lexoffice: msg({
    id: 'plugin.description.lexoffice',
    message: 'Create, search, and manage documents, notes, and articles in Lexoffice.',
  }),
  linear: msg({
    id: 'plugin.description.linear',
    message: 'Create, update, and organize issues, projects, and teams.',
  }),
  linguapop: msg({
    id: 'plugin.description.linguapop',
    message: 'Search and retrieve education workflows in Linguapop.',
  }),
  linkedin: msg({
    id: 'plugin.description.linkedin',
    message: 'Publish updates, manage profiles, and access professional network data.',
  }),
  linkedin_ads: msg({
    id: 'plugin.description.linkedin_ads',
    message: 'Create, search, and manage ads, leads, and forms in Linkedin Ads.',
  }),
  linkhut: msg({
    id: 'plugin.description.linkhut',
    message: 'Create, search, and manage bookmark managers workflows in Linkhut.',
  }),
  linkly: msg({
    id: 'plugin.description.linkly',
    message: 'Create, search, and manage webhooks and workspaces in Linkly.',
  }),
  linkup: msg({
    id: 'plugin.description.linkup',
    message:
      'Create, search, and manage ai web scraping workflows and developer tools workflows in Linkup.',
  }),
  listclean: msg({
    id: 'plugin.description.listclean',
    message: 'Validate and manage accounts, emails, and status in Listclean.',
  }),
  listennotes: msg({
    id: 'plugin.description.listennotes',
    message: 'Create, search, and manage audiences, databases, and requests in Listen Notes.',
  }),
  livesession: msg({
    id: 'plugin.description.livesession',
    message: 'Search and retrieve analytics workflows in Livesession.',
  }),
  llmwhisperer: msg({
    id: 'plugin.description.llmwhisperer',
    message: 'Create, search, and manage webhooks, documents, and status in LLMWhisperer.',
  }),
  lmnt: msg({
    id: 'plugin.description.lmnt',
    message: 'Generate and manage accounts in LMNT.',
  }),
  lob: msg({
    id: 'plugin.description.lob',
    message: 'Validate and manage marketing automation workflows in Lob.',
  }),
  lodgify: msg({
    id: 'plugin.description.lodgify',
    message: 'Create, search, and manage channels, webhooks, and requests in Lodgify.',
  }),
  logo_dev: msg({
    id: 'plugin.description.logo_dev',
    message: 'Search and retrieve images in Logo.dev.',
  }),
  loomio: msg({
    id: 'plugin.description.loomio',
    message: 'Search and retrieve groups in Loomio.',
  }),
  loops_so: msg({
    id: 'plugin.description.loops_so',
    message: 'Create, search, and manage contacts and events in Loops.so.',
  }),
  loyverse: msg({
    id: 'plugin.description.loyverse',
    message: 'Create, search, and manage customers, webhooks, and images in Loyverse.',
  }),
  lusha: msg({
    id: 'plugin.description.lusha',
    message: 'Create, search, and manage subscriptions in Lusha.',
  }),
  magnetic: msg({
    id: 'plugin.description.magnetic',
    message: 'Create, search, and manage tasks, contacts, and users in Magnetic.',
  }),
  mailbluster: msg({
    id: 'plugin.description.mailbluster',
    message: 'Create, search, and manage leads, orders, and products in MailBluster.',
  }),
  mailboxlayer: msg({
    id: 'plugin.description.mailboxlayer',
    message: 'Search and retrieve emails in Mailboxlayer.',
  }),
  mailcheck: msg({
    id: 'plugin.description.mailcheck',
    message: 'Validate and manage emails in Mailcheck.',
  }),
  mailchimp: msg({
    id: 'plugin.description.mailchimp',
    message: 'Manage audiences, campaigns, templates, reports, and marketing automation.',
  }),
  mailcoach: msg({
    id: 'plugin.description.mailcoach',
    message: 'Create, search, and manage campaigns, emails, and users in Mailcoach.',
  }),
  mailercloud: msg({
    id: 'plugin.description.mailercloud',
    message:
      'Create, search, and manage email newsletters workflows and marketing automation workflows in Mailercloud.',
  }),
  mailerlite: msg({
    id: 'plugin.description.mailerlite',
    message: 'Create, search, and manage groups, products, and customers in MailerLite.',
  }),
  mailersend: msg({
    id: 'plugin.description.mailersend',
    message: 'Create, search, and manage webhooks, activities, and users in MailerSend.',
  }),
  mails_so: msg({
    id: 'plugin.description.mails_so',
    message: 'Validate and manage emails in Mails.so.',
  }),
  mailsoftly: msg({
    id: 'plugin.description.mailsoftly',
    message: 'Create, search, and manage contacts, emails, and status in Mailsoftly.',
  }),
  mailtrap: msg({
    id: 'plugin.description.mailtrap',
    message: 'Create, search, and manage contacts, emails, and projects in Mailtrap.',
  }),
  maintainx: msg({
    id: 'plugin.description.maintainx',
    message: 'Create, search, and manage orders, requests, and locations in Maintainx.',
  }),
  make: msg({
    id: 'plugin.description.make',
    message: 'Create, search, and manage users, emails, and reviews in Make.',
  }),
  manus: msg({
    id: 'plugin.description.manus',
    message: 'Create, search, and manage tasks, files, and webhooks in Manus.',
  }),
  mapbox: msg({
    id: 'plugin.description.mapbox',
    message: 'Search and retrieve maps, images, and posts in Mapbox.',
  }),
  mapulus: msg({
    id: 'plugin.description.mapulus',
    message: 'Find interactive maps and retrieve location details.',
  }),
  marketstack: msg({
    id: 'plugin.description.marketstack',
    message: 'Search and retrieve developer tools workflows and analytics workflows in Marketstack.',
  }),
  matterport: msg({
    id: 'plugin.description.matterport',
    message: 'Create and manage events and webhooks in Matterport.',
  }),
  maxio: msg({
    id: 'plugin.description.maxio',
    message: 'Validate and manage subscriptions, products, and invoices in Maxio.',
  }),
  melo: msg({
    id: 'plugin.description.melo',
    message: 'Search and retrieve webhooks in Melo.',
  }),
  mem: msg({
    id: 'plugin.description.mem',
    message: 'Create, search, and manage collections, notes, and contents in Mem.',
  }),
  mem0: msg({
    id: 'plugin.description.mem0',
    message: 'Create, search, update, and organize persistent agent memories.',
  }),
  memberspot: msg({
    id: 'plugin.description.memberspot',
    message: 'Create, search, and manage users, courses, and orders in Memberspot.',
  }),
  memberstack: msg({
    id: 'plugin.description.memberstack',
    message: 'Create, search, and manage members in Memberstack.',
  }),
  membervault: msg({
    id: 'plugin.description.membervault',
    message: 'Create, search, and manage users in Membervault.',
  }),
  mercury_mcp: msg({
    id: 'plugin.description.mercury_mcp',
    message: 'Review business accounts, balances, transactions, cards, and statements.',
  }),
  metaads: msg({
    id: 'plugin.description.metaads',
    message: 'Create, search, and manage ads, audiences, and campaigns in Meta Ads.',
  }),
  metabase: msg({
    id: 'plugin.description.metabase',
    message: 'Transcribe and translate posts, cards, and databases in Metabase.',
  }),
  metaphor: msg({
    id: 'plugin.description.metaphor',
    message:
      'Search and retrieve artificial intelligence workflows and developer tools workflows in Metaphor.',
  }),
  metatextai: msg({
    id: 'plugin.description.metatextai',
    message: 'Search and extract teams in Metatextai.',
  }),
  mezmo: msg({
    id: 'plugin.description.mezmo',
    message: 'Create, search, and manage alerts, members, and pipelines in Mezmo.',
  }),
  microsoft_clarity: msg({
    id: 'plugin.description.microsoft_clarity',
    message: 'Search and retrieve analytics workflows in Microsoft Clarity.',
  }),
  microsoft_power_bi: msg({
    id: 'plugin.description.microsoft_power_bi',
    message: 'Generate and manage groups, reports, and posts in Microsoft Power Bi.',
  }),
  microsoft_teams: msg({
    id: 'plugin.description.microsoft_teams',
    message: 'Send messages, manage teams, channels, meetings, and members.',
  }),
  minerstat: msg({
    id: 'plugin.description.minerstat',
    message: 'Search and retrieve activities in Minerstat.',
  }),
  miro: msg({
    id: 'plugin.description.miro',
    message: 'Create, search, and manage boards, cards, and documents in Miro.',
  }),
  missive: msg({
    id: 'plugin.description.missive',
    message: 'Create, search, and manage conversations, contacts, and tasks in Missive.',
  }),
  mistral_ai: msg({
    id: 'plugin.description.mistral_ai',
    message: 'Create, search, and manage documents, conversations, and files in Mistral AI.',
  }),
  mixmax: msg({
    id: 'plugin.description.mixmax',
    message: 'Create, search, and manage contacts, groups, and teams in Mixmax.',
  }),
  mixpanel: msg({
    id: 'plugin.description.mixpanel',
    message: 'Analyze events, funnels, cohorts, retention, and product usage.',
  }),
  mobbin_mcp: msg({
    id: 'plugin.description.mobbin_mcp',
    message: 'Search app screens, user flows, and interface design patterns.',
  }),
  mocean: msg({
    id: 'plugin.description.mocean',
    message: 'Create, search, and manage messages, status, and webhooks in Mocean.',
  }),
  moco: msg({
    id: 'plugin.description.moco',
    message: 'Create, search, and manage projects, invoices, and accounts in Moco.',
  }),
  modelry: msg({
    id: 'plugin.description.modelry',
    message: 'Create, search, and manage products, workspaces, and orders in Modelry.',
  }),
  monday: msg({
    id: 'plugin.description.monday',
    message: 'Create, search, and manage boards, workspaces, and teams in Monday.',
  }),
  monday_mcp: msg({
    id: 'plugin.description.monday_mcp',
    message: 'Manage boards, projects, documents, dashboards, and team workflows.',
  }),
  moneybird: msg({
    id: 'plugin.description.moneybird',
    message: 'Create, search, and manage contacts, invoices, and notes in Moneybird.',
  }),
  moonclerk: msg({
    id: 'plugin.description.moonclerk',
    message: 'Search and retrieve payment processing workflows in Moonclerk.',
  }),
  moosend: msg({
    id: 'plugin.description.moosend',
    message: 'Create, search, and manage campaigns, accounts, and emails in Moosend.',
  }),
  mopinion: msg({
    id: 'plugin.description.mopinion',
    message: 'Search and retrieve reports and accounts in Mopinion.',
  }),
  more_trees: msg({
    id: 'plugin.description.more_trees',
    message: 'Create, search, and manage users in More Trees.',
  }),
  motion: msg({
    id: 'plugin.description.motion',
    message: 'Create, search, and manage tasks, projects, and comments in Motion.',
  }),
  moz: msg({
    id: 'plugin.description.moz',
    message: 'Search and retrieve posts, sites, and status in Moz.',
  }),
  msg91: msg({
    id: 'plugin.description.msg91',
    message: 'Validate and manage events and users in Msg91.',
  }),
  mural: msg({
    id: 'plugin.description.mural',
    message: 'Create, search, and manage workspaces, notes, and requests in Mural.',
  }),
  mx_technologies: msg({
    id: 'plugin.description.mx_technologies',
    message: 'Create, search, and manage accounts, members, and transactions in MX Technologies.',
  }),
  mx_toolbox: msg({
    id: 'plugin.description.mx_toolbox',
    message: 'Monitor and manage records and status in MXToolbox.',
  }),
  nango: msg({
    id: 'plugin.description.nango',
    message: 'Create, search, and manage posts, proxies, and sessions in Nango.',
  }),
  nano_nets: msg({
    id: 'plugin.description.nano_nets',
    message: 'Create, search, and manage files in Nanonets.',
  }),
  nasa: msg({
    id: 'plugin.description.nasa',
    message: 'Create, search, and manage collections, documents, and files in Nasa.',
  }),
  nasdaq: msg({
    id: 'plugin.description.nasdaq',
    message: 'Search and retrieve tables in Nasdaq.',
  }),
  needle: msg({
    id: 'plugin.description.needle',
    message: 'Create, search, and manage collections and files in Needle.',
  }),
  neo4j: msg({
    id: 'plugin.description.neo4j',
    message: 'Create, search, and manage projects, ips, and sessions in Neo4J.',
  }),
  neon: msg({
    id: 'plugin.description.neon',
    message: 'Manage Postgres projects, branches, databases, roles, and endpoints.',
  }),
  nethunt_crm: msg({
    id: 'plugin.description.nethunt_crm',
    message: 'Create, search, and manage records and folders in NetHunt CRM.',
  }),
  netsuite: msg({
    id: 'plugin.description.netsuite',
    message: 'Create, search, and manage customers, orders, and payments in Netsuite.',
  }),
  neuronwriter: msg({
    id: 'plugin.description.neuronwriter',
    message: 'Create and manage contents in Neuronwriter.',
  }),
  neutrino: msg({
    id: 'plugin.description.neutrino',
    message: 'Validate and manage ips, emails, and images in Neutrino.',
  }),
  neverbounce: msg({
    id: 'plugin.description.neverbounce',
    message: 'Create, search, and manage accounts, events, and jobs in NeverBounce.',
  }),
  new_relic: msg({
    id: 'plugin.description.new_relic',
    message: 'Monitor and manage alerts, channels, and credentials in New Relic.',
  }),
  news_api: msg({
    id: 'plugin.description.news_api',
    message:
      'Search and retrieve news & lifestyle workflows and developer tools workflows in NewsAPI.',
  }),
  nextdns: msg({
    id: 'plugin.description.nextdns',
    message: 'Create, search, and manage ips and status in Nextdns.',
  }),
  ngrok: msg({
    id: 'plugin.description.ngrok',
    message: 'Create, search, and manage events, ips, and endpoints in Ngrok.',
  }),
  niftyimages: msg({
    id: 'plugin.description.niftyimages',
    message: 'Search and retrieve users in Niftyimages.',
  }),
  ninox: msg({
    id: 'plugin.description.ninox',
    message: 'Create, search, and manage records and teams in Ninox.',
  }),
  nocodb: msg({
    id: 'plugin.description.nocodb',
    message: 'Create, search, and manage tables, reports, and status in NocoDB.',
  }),
  nocrm_io: msg({
    id: 'plugin.description.nocrm_io',
    message: 'Create, search, and manage leads, status, and users in NoCRM.io.',
  }),
  northflank: msg({
    id: 'plugin.description.northflank',
    message: 'Create, search, and manage projects in Northflank.',
  }),
  notion: msg({
    id: 'plugin.description.notion',
    message: 'Search workspace content, update pages, and manage databases.',
  }),
  nozbe_teams: msg({
    id: 'plugin.description.nozbe_teams',
    message: 'Create, search, and manage projects, tasks, and teams in Nozbe Teams.',
  }),
  npm: msg({
    id: 'plugin.description.npm',
    message: 'Create, search, and manage users in Npm.',
  }),
  ntfy: msg({
    id: 'plugin.description.ntfy',
    message: 'Create, search, and manage accounts, subscriptions, and files in Ntfy.',
  }),
  nusii_proposals: msg({
    id: 'plugin.description.nusii_proposals',
    message: 'Create, search, and manage webhooks, endpoints, and accounts in Nusii proposals.',
  }),
  nutshell: msg({
    id: 'plugin.description.nutshell',
    message: 'Create, search, and manage accounts, pipelines, and reports in Nutshell.',
  }),
  ocr_web_service: msg({
    id: 'plugin.description.ocr_web_service',
    message: 'Search and retrieve accounts in OCR Web Service.',
  }),
  ocrspace: msg({
    id: 'plugin.description.ocrspace',
    message: 'Search and retrieve images and posts in OCR.space.',
  }),
  odoo: msg({
    id: 'plugin.description.odoo',
    message: 'Create, search, and manage invoices, contacts, and records in Odoo.',
  }),
  oksign: msg({
    id: 'plugin.description.oksign',
    message: 'Create, search, and manage documents in Oksign.',
  }),
  ollama: msg({
    id: 'plugin.description.ollama',
    message: 'Generate and manage ai models workflows and developer tools workflows in Ollama.',
  }),
  omnisend: msg({
    id: 'plugin.description.omnisend',
    message: 'Create, search, and manage products, orders, and contacts in Omnisend.',
  }),
  one_drive: msg({
    id: 'plugin.description.one_drive',
    message: 'Search, upload, organize, share, and manage cloud files.',
  }),
  onedesk: msg({
    id: 'plugin.description.onedesk',
    message: 'Create, search, and manage comments, tasks, and attachments in Onedesk.',
  }),
  onenote: msg({
    id: 'plugin.description.onenote',
    message: 'Validate and manage groups, sites, and users in Microsoft OneNote.',
  }),
  onepage: msg({
    id: 'plugin.description.onepage',
    message: 'Search and retrieve requests and posts in Onepage.',
  }),
  onesignal_rest_api: msg({
    id: 'plugin.description.onesignal_rest_api',
    message:
      'Create, search, and manage users, activities, and subscriptions in OneSignal REST API.',
  }),
  onesignal_user_auth: msg({
    id: 'plugin.description.onesignal_user_auth',
    message: 'Create and manage users, messages, and subscriptions in OneSignal User Auth.',
  }),
  open_sea: msg({
    id: 'plugin.description.open_sea',
    message: 'Create, search, and manage collections, orders, and accounts in OpenSea.',
  }),
  openai: msg({
    id: 'plugin.description.openai',
    message: 'Validate and manage files, conversations, and videos in OpenAI.',
  }),
  opencage: msg({
    id: 'plugin.description.opencage',
    message: 'Access and manage developer tools workflows in Opencage.',
  }),
  opengraph_io: msg({
    id: 'plugin.description.opengraph_io',
    message: 'Search and extract sites in OpenGraph.io.',
  }),
  openperplex: msg({
    id: 'plugin.description.openperplex',
    message:
      'Search and retrieve artificial intelligence workflows and ai web scraping workflows in Openperplex.',
  }),
  openrouter: msg({
    id: 'plugin.description.openrouter',
    message: 'Create, search, and manage messages and users in Openrouter.',
  }),
  openweather_api: msg({
    id: 'plugin.description.openweather_api',
    message: 'Create, search, and manage posts and maps in OpenWeather API.',
  }),
  optimoroute: msg({
    id: 'plugin.description.optimoroute',
    message: 'Create, search, and manage orders and status in OptimoRoute.',
  }),
  outline: msg({
    id: 'plugin.description.outline',
    message: 'Create, search, and manage documents, groups, and collections in Outline.',
  }),
  outlook: msg({
    id: 'plugin.description.outlook',
    message: 'Write, search, and manage emails, calendars, contacts, and events.',
  }),
  owl_protocol: msg({
    id: 'plugin.description.owl_protocol',
    message: 'Search and retrieve collections and projects in Owl Protocol.',
  }),
  page_x: msg({
    id: 'plugin.description.page_x',
    message: 'Create and manage leads and pages in Page X.',
  }),
  pagerduty: msg({
    id: 'plugin.description.pagerduty',
    message: 'Create, search, and manage incidents, status, and users in PagerDuty.',
  }),
  pandadoc: msg({
    id: 'plugin.description.pandadoc',
    message: 'Create, search, and manage documents, contacts, and folders in PandaDoc.',
  }),
  paperform: msg({
    id: 'plugin.description.paperform',
    message: 'Search and retrieve forms & surveys workflows in Paperform.',
  }),
  paradym: msg({
    id: 'plugin.description.paradym',
    message: 'Create, search, and manage credentials, projects, and certificates in Paradym.',
  }),
  parallel: msg({
    id: 'plugin.description.parallel',
    message: 'Search and extract tasks, groups, and events in Parallel.',
  }),
  parma: msg({
    id: 'plugin.description.parma',
    message: 'Create, search, and manage groups, notes, and users in Parma.',
  }),
  parsehub: msg({
    id: 'plugin.description.parsehub',
    message:
      'Search and retrieve ai web scraping workflows and developer tools workflows in Parsehub.',
  }),
  parsera: msg({
    id: 'plugin.description.parsera',
    message: 'Search and extract proxies in Parsera.',
  }),
  parseur: msg({
    id: 'plugin.description.parseur',
    message: 'Create, search, and manage documents, webhooks, and emails in Parseur.',
  }),
  parsio_io: msg({
    id: 'plugin.description.parsio_io',
    message: 'Create, search, and manage documents, webhooks, and files in Parsio.io.',
  }),
  passcreator: msg({
    id: 'plugin.description.passcreator',
    message: 'Create, search, and manage status in Passcreator.',
  }),
  passslot: msg({
    id: 'plugin.description.passslot',
    message:
      'Create, search, and manage event management workflows and developer tools workflows in Passslot.',
  }),
  payhere: msg({
    id: 'plugin.description.payhere',
    message: 'Create, search, and manage companies and users in Payhere.',
  }),
  payhip: msg({
    id: 'plugin.description.payhip',
    message: 'Validate and manage events, webhooks, and subscriptions in Payhip.',
  }),
  paypal: msg({
    id: 'plugin.description.paypal',
    message: 'Validate and manage webhooks, invoices, and payments in Paypal.',
  }),
  paystack: msg({
    id: 'plugin.description.paystack',
    message: 'Validate and manage payments, requests, and transactions in Paystack.',
  }),
  pdf_api_io: msg({
    id: 'plugin.description.pdf_api_io',
    message: 'Search and retrieve documents workflows and developer tools workflows in PDF-API.io.',
  }),
  pdf_co: msg({
    id: 'plugin.description.pdf_co',
    message: 'Search and extract documents, files, and posts in PDF.co.',
  }),
  pdf4me: msg({
    id: 'plugin.description.pdf4me',
    message: 'Search and extract forms and images in Pdf4me.',
  }),
  pdfless: msg({
    id: 'plugin.description.pdfless',
    message: 'Search and retrieve documents and workspaces in Pdfless.',
  }),
  pdfmonkey: msg({
    id: 'plugin.description.pdfmonkey',
    message: 'Create, search, and manage documents, cards, and files in PDFMonkey.',
  }),
  penpot: msg({
    id: 'plugin.description.penpot',
    message: 'Validate and manage files, teams, and comments in Penpot.',
  }),
  peopledatalabs: msg({
    id: 'plugin.description.peopledatalabs',
    message: 'Enrich people and company records with professional data.',
  }),
  perigon: msg({
    id: 'plugin.description.perigon',
    message: 'Search and retrieve news & lifestyle workflows and analytics workflows in Perigon.',
  }),
  perplexityai: msg({
    id: 'plugin.description.perplexityai',
    message: 'Research topics, generate answers, and create contextual embeddings.',
  }),
  persistiq: msg({
    id: 'plugin.description.persistiq',
    message: 'Create, search, and manage leads and campaigns in Persistiq.',
  }),
  persona: msg({
    id: 'plugin.description.persona',
    message: 'Create, search, and manage address, webhooks, and accounts in Persona.',
  }),
  pexels: msg({
    id: 'plugin.description.pexels',
    message: 'Search and retrieve collections and videos in Pexels.',
  }),
  phantombuster: msg({
    id: 'plugin.description.phantombuster',
    message: 'Generate and manage posts, leads, and companies in PhantomBuster.',
  }),
  piggy: msg({
    id: 'plugin.description.piggy',
    message: 'Create, search, and manage contacts and emails in Piggy.',
  }),
  piloterr: msg({
    id: 'plugin.description.piloterr',
    message: 'Search and retrieve products in Piloterr.',
  }),
  pilvio: msg({
    id: 'plugin.description.pilvio',
    message: 'Create, search, and manage users in Pilvio.',
  }),
  pinecone: msg({
    id: 'plugin.description.pinecone',
    message: 'Create, search, and manage files, jobs, and projects in Pinecone.',
  }),
  pingdom: msg({
    id: 'plugin.description.pingdom',
    message: 'Search and retrieve maintenances, contacts, and teams in Pingdom.',
  }),
  pipedrive: msg({
    id: 'plugin.description.pipedrive',
    message: 'Create, search, and manage deals, products, and users in Pipedrive.',
  }),
  pipeline_crm: msg({
    id: 'plugin.description.pipeline_crm',
    message: 'Create, search, and manage pipelines, companies, and deals in Pipeline CRM.',
  }),
  placekey: msg({
    id: 'plugin.description.placekey',
    message: 'Search and retrieve address in Placekey.',
  }),
  placid: msg({
    id: 'plugin.description.placid',
    message: 'Create, search, and manage collections in Placid.',
  }),
  plain: msg({
    id: 'plugin.description.plain',
    message: 'Create, search, and manage customers, groups, and companies in Plain.',
  }),
  planly: msg({
    id: 'plugin.description.planly',
    message: 'Create, search, and manage teams and schedules in Planly.',
  }),
  planyo_online_booking: msg({
    id: 'plugin.description.planyo_online_booking',
    message: 'Create, search, and manage bookings and users in Planyo Online Booking.',
  }),
  plasmic: msg({
    id: 'plugin.description.plasmic',
    message: 'Access and manage website builders workflows and app builder workflows in Plasmic.',
  }),
  platerecognizer: msg({
    id: 'plugin.description.platerecognizer',
    message:
      'Search and retrieve artificial intelligence workflows and developer tools workflows in Plate Recognizer.',
  }),
  plausible_analytics: msg({
    id: 'plugin.description.plausible_analytics',
    message: 'Search and retrieve events, records, and sites in Plausible Analytics.',
  }),
  plisio: msg({
    id: 'plugin.description.plisio',
    message: 'Create, search, and manage invoices and emails in Plisio.',
  }),
  pointagram: msg({
    id: 'plugin.description.pointagram',
    message:
      'Create, search, and manage productivity workflows and task management workflows in Pointagram.',
  }),
  polygon: msg({
    id: 'plugin.description.polygon',
    message: 'Search and retrieve companies, files, and products in Polygon.',
  }),
  polygon_io: msg({
    id: 'plugin.description.polygon_io',
    message: 'Search and retrieve files and status in Polygon.io.',
  }),
  polymarket: msg({
    id: 'plugin.description.polymarket',
    message: 'Create, search, and manage orders, events, and accounts in Polymarket US.',
  }),
  polymarket_us: msg({
    id: 'plugin.description.polymarket_us',
    message: 'Trade prediction markets and manage orders, positions, and balances.',
  }),
  poof: msg({
    id: 'plugin.description.poof',
    message: 'Create, search, and manage address, invoices, and payments in Poof.',
  }),
  postalytics: msg({
    id: 'plugin.description.postalytics',
    message: 'Create, search, and manage contacts, accounts, and campaigns in Postalytics.',
  }),
  postgrid: msg({
    id: 'plugin.description.postgrid',
    message: 'Create, search, and manage webhooks, orders, and accounts in Postgrid.',
  }),
  postgrid_verify: msg({
    id: 'plugin.description.postgrid_verify',
    message: 'Validate and manage address in PostGrid Verify.',
  }),
  posthog: msg({
    id: 'plugin.description.posthog',
    message: 'Analyze product usage, manage events, experiments, and feature flags.',
  }),
  postiz_mcp: msg({
    id: 'plugin.description.postiz_mcp',
    message: 'Create, schedule, and publish social posts, images, and videos.',
  }),
  postman: msg({
    id: 'plugin.description.postman',
    message: 'Monitor and manage collections, comments, and files in Postman.',
  }),
  postmark: msg({
    id: 'plugin.description.postmark',
    message: 'Validate and manage messages, webhooks, and emails in Postmark.',
  }),
  prerender: msg({
    id: 'plugin.description.prerender',
    message: 'Create, search, and manage pages, reports, and status in Prerender.',
  }),
  printautopilot: msg({
    id: 'plugin.description.printautopilot',
    message: 'Create, search, and manage documents and files in Printautopilot.',
  }),
  prisma: msg({
    id: 'plugin.description.prisma',
    message: 'Create, search, and manage databases, projects, and workspaces in Prisma.',
  }),
  prismic: msg({
    id: 'plugin.description.prismic',
    message: 'Search and retrieve contents and repositories in Prismic.',
  }),
  proabono: msg({
    id: 'plugin.description.proabono',
    message: 'Create, search, and manage customers, subscriptions, and address in Proabono.',
  }),
  process_street: msg({
    id: 'plugin.description.process_street',
    message: 'Create, search, and manage workflows in Process Street.',
  }),
  procfu: msg({
    id: 'plugin.description.procfu',
    message: 'Create, search, and manage images in Procfu.',
  }),
  productboard: msg({
    id: 'plugin.description.productboard',
    message: 'Create, search, and manage companies, releases, and notes in Productboard.',
  }),
  productlane: msg({
    id: 'plugin.description.productlane',
    message: 'Create, search, and manage companies, contacts, and events in Productlane.',
  }),
  project_bubble: msg({
    id: 'plugin.description.project_bubble',
    message: 'Search and retrieve projects and records in Project Bubble.',
  }),
  promptmate_io: msg({
    id: 'plugin.description.promptmate_io',
    message: 'Create, search, and manage webhooks, jobs, and users in Promptmate.io.',
  }),
  proofly: msg({
    id: 'plugin.description.proofly',
    message: 'Search and retrieve activities and users in Proofly.',
  }),
  proxiedmail: msg({
    id: 'plugin.description.proxiedmail',
    message: 'Create, search, and manage proxies and webhooks in Proxiedmail.',
  }),
  push_by_techulus: msg({
    id: 'plugin.description.push_by_techulus',
    message: 'Create and manage teams, groups, and members in Push by Techulus.',
  }),
  pushbullet: msg({
    id: 'plugin.description.pushbullet',
    message: 'Create, search, and manage requests and users in Pushbullet.',
  }),
  pushover: msg({
    id: 'plugin.description.pushover',
    message: 'Validate and manage groups, users, and teams in Pushover.',
  }),
  pylon_mcp: msg({
    id: 'plugin.description.pylon_mcp',
    message: 'Manage customer support issues, accounts, contacts, and conversations.',
  }),
  quaderno: msg({
    id: 'plugin.description.quaderno',
    message: 'Validate and manage invoices, contacts, and products in Quaderno.',
  }),
  quickbooks: msg({
    id: 'plugin.description.quickbooks',
    message: 'Create, search, and manage reports, payments, and accounts in QuickBooks.',
  }),
  radar: msg({
    id: 'plugin.description.radar',
    message: 'Create, search, and manage locations, users, and address in Radar.',
  }),
  rafflys: msg({
    id: 'plugin.description.rafflys',
    message: 'Search and retrieve users in Rafflys.',
  }),
  ragic: msg({
    id: 'plugin.description.ragic',
    message: 'Create, search, and manage files, records, and reports in Ragic.',
  }),
  ragie: msg({
    id: 'plugin.description.ragie',
    message: 'Create, search, and manage documents, contents, and posts in Ragie.',
  }),
  railway: msg({
    id: 'plugin.description.railway',
    message: 'Create, search, and manage users, projects, and workspaces in Railway.',
  }),
  raisely: msg({
    id: 'plugin.description.raisely',
    message: 'Create, search, and manage campaigns, users, and posts in Raisely.',
  }),
  ramp: msg({
    id: 'plugin.description.ramp',
    message: 'Create, search, and manage cards, posts, and users in Ramp.',
  }),
  rawg_video_games_database: msg({
    id: 'plugin.description.rawg_video_games_database',
    message: 'Search and retrieve databases, videos, and teams in RAWG Video Games Database.',
  }),
  razorpay: msg({
    id: 'plugin.description.razorpay',
    message: 'Create, search, and manage payments, invoices, and customers in Razorpay.',
  }),
  re_amaze: msg({
    id: 'plugin.description.re_amaze',
    message: 'Search and retrieve customer support workflows and team chat workflows in Re:amaze.',
  }),
  realphonevalidation: msg({
    id: 'plugin.description.realphonevalidation',
    message: 'Validate and manage phones and emails in Realphonevalidation.',
  }),
  recallai: msg({
    id: 'plugin.description.recallai',
    message: 'Create, search, and manage calendars, groups, and meetings in Recall.ai.',
  }),
  recruitee: msg({
    id: 'plugin.description.recruitee',
    message: 'Create, search, and manage companies, notes, and jobs in Recruitee.',
  }),
  redcircle_api: msg({
    id: 'plugin.description.redcircle_api',
    message: 'Create, search, and manage collections, requests, and accounts in RedCircle API.',
  }),
  reddit: msg({
    id: 'plugin.description.reddit',
    message: 'Search communities, publish posts, manage comments, and moderate discussions.',
  }),
  reddit_ads: msg({
    id: 'plugin.description.reddit_ads',
    message: 'Generate and manage products, ads, and audiences in Reddit Ads.',
  }),
  referralrock: msg({
    id: 'plugin.description.referralrock',
    message: 'Create, search, and manage posts, emails, and members in ReferralRock.',
  }),
  refiner: msg({
    id: 'plugin.description.refiner',
    message: 'Create, search, and manage contacts, accounts, and events in Refiner.',
  }),
  remarkety: msg({
    id: 'plugin.description.remarkety',
    message:
      'Create, search, and manage marketing automation workflows and drip emails workflows in Remarkety.',
  }),
  remote_retrieval: msg({
    id: 'plugin.description.remote_retrieval',
    message: 'Validate and manage orders, companies, and users in Remote Retrieval.',
  }),
  remove_bg: msg({
    id: 'plugin.description.remove_bg',
    message: 'Create, search, and manage accounts in Remove.bg.',
  }),
  render: msg({
    id: 'plugin.description.render',
    message: 'Validate and manage groups, files, and credentials in Render.',
  }),
  renderform: msg({
    id: 'plugin.description.renderform',
    message:
      'Create, search, and manage images & design workflows and developer tools workflows in Renderform.',
  }),
  rentman: msg({
    id: 'plugin.description.rentman',
    message: 'Create, search, and manage collections, projects, and files in Rentman.',
  }),
  repairshopr: msg({
    id: 'plugin.description.repairshopr',
    message: 'Create, search, and manage tickets, invoices, and posts in RepairShopr.',
  }),
  replicate: msg({
    id: 'plugin.description.replicate',
    message: 'Create, search, and manage accounts in Replicate.',
  }),
  reply: msg({
    id: 'plugin.description.reply',
    message: 'Generate and manage contacts, emails, and accounts in Reply.',
  }),
  reply_io: msg({
    id: 'plugin.description.reply_io',
    message: 'Generate and manage contacts, accounts, and emails in Reply.io.',
  }),
  resend: msg({
    id: 'plugin.description.resend',
    message: 'Validate and manage contacts, emails, and webhooks in Resend.',
  }),
  respond_io: msg({
    id: 'plugin.description.respond_io',
    message: 'Create, search, and manage comments, contacts, and messages in Respond.io.',
  }),
  retailed: msg({
    id: 'plugin.description.retailed',
    message: 'Search and retrieve products in Retailed.',
  }),
  retellai: msg({
    id: 'plugin.description.retellai',
    message: 'Create, search, and manage conversations and phones in Retell AI.',
  }),
  retently: msg({
    id: 'plugin.description.retently',
    message: 'Create, search, and manage customers in Retently.',
  }),
  rev: msg({
    id: 'plugin.description.rev',
    message: 'Create, search, and manage jobs and accounts in Rev AI.',
  }),
  rev_ai: msg({
    id: 'plugin.description.rev_ai',
    message: 'Create, search, and manage jobs and accounts in Rev AI.',
  }),
  revolt: msg({
    id: 'plugin.description.revolt',
    message: 'Create, search, and manage users, messages, and channels in Revolt.',
  }),
  ritekit: msg({
    id: 'plugin.description.ritekit',
    message: 'Create, search, and manage emails, ads, and images in Ritekit.',
  }),
  rize: msg({
    id: 'plugin.description.rize',
    message: 'Create, search, and manage cards, accounts, and images in Rize.',
  }),
  rkvst: msg({
    id: 'plugin.description.rkvst',
    message: 'Create, search, and manage assets, events, and attachments in Rkvst.',
  }),
  roam: msg({
    id: 'plugin.description.roam',
    message: 'Create, search, and manage groups, users, and meetings in Roam.',
  }),
  roboflow: msg({
    id: 'plugin.description.roboflow',
    message: 'Validate and manage workflows in Roboflow.',
  }),
  rocket_reach: msg({
    id: 'plugin.description.rocket_reach',
    message: 'Search and retrieve companies, accounts, and status in RocketReach.',
  }),
  rocketadmin: msg({
    id: 'plugin.description.rocketadmin',
    message: 'Validate and manage tables, posts, and emails in Rocketadmin.',
  }),
  rocketlane: msg({
    id: 'plugin.description.rocketlane',
    message: 'Create, search, and manage tasks, conversations, and projects in Rocketlane.',
  }),
  rollbar: msg({
    id: 'plugin.description.rollbar',
    message: 'Search and retrieve teams, users, and projects in Rollbar.',
  }),
  rootly: msg({
    id: 'plugin.description.rootly',
    message: 'Create, search, and manage incidents in Rootly.',
  }),
  rosette_text_analytics: msg({
    id: 'plugin.description.rosette_text_analytics',
    message: 'Access and manage address in Rosette Text Analytics.',
  }),
  route4me: msg({
    id: 'plugin.description.route4me',
    message: 'Create, search, and manage address, locations, and users in Route4me.',
  }),
  rudderstack_transformation: msg({
    id: 'plugin.description.rudderstack_transformation',
    message:
      'Create, search, and manage analytics workflows and developer tools workflows in RudderStack Transformation.',
  }),
  runpod: msg({
    id: 'plugin.description.runpod',
    message: 'Create, search, and manage endpoints and users in RunPod.',
  }),
  safetyculture: msg({
    id: 'plugin.description.safetyculture',
    message: 'Create, search, and manage assets, users, and folders in SafetyCulture.',
  }),
  salesflare: msg({
    id: 'plugin.description.salesflare',
    message: 'Create, search, and manage accounts, workflows, and contacts in Salesflare.',
  }),
  salesforce: msg({
    id: 'plugin.description.salesforce',
    message: 'Manage leads, contacts, accounts, opportunities, and CRM records.',
  }),
  salesforce_service_cloud: msg({
    id: 'plugin.description.salesforce_service_cloud',
    message: 'Generate and manage records, requests, and sessions in Salesforce Service Cloud.',
  }),
  salesmate: msg({
    id: 'plugin.description.salesmate',
    message: 'Create, search, and manage companies and products in Salesmate.',
  }),
  sanity: msg({
    id: 'plugin.description.sanity',
    message: 'Validate and manage roles, users, and documents in Sanity.',
  }),
  sap_successfactors: msg({
    id: 'plugin.description.sap_successfactors',
    message: 'Create, search, and manage jobs, sessions, and groups in SAP SuccessFactors.',
  }),
  satismeter: msg({
    id: 'plugin.description.satismeter',
    message:
      'Create, search, and manage forms & surveys workflows and analytics workflows in Satismeter.',
  }),
  saucelabs: msg({
    id: 'plugin.description.saucelabs',
    message: 'Search and retrieve status in Saucelabs.',
  }),
  scale_ai: msg({
    id: 'plugin.description.scale_ai',
    message: 'Create, search, and manage tasks, projects, and files in Scale ai.',
  }),
  scheduleonce: msg({
    id: 'plugin.description.scheduleonce',
    message: 'Create, search, and manage bookings, users, and contacts in Scheduleonce.',
  }),
  scrape_do: msg({
    id: 'plugin.description.scrape_do',
    message: 'Search and extract jobs, accounts, and pages in Scrape Do.',
  }),
  scrapegraph_ai: msg({
    id: 'plugin.description.scrapegraph_ai',
    message: 'Validate and manage status, endpoints, and products in Scrapegraph Ai.',
  }),
  scrapfly: msg({
    id: 'plugin.description.scrapfly',
    message: 'Search and extract accounts, posts, and status in Scrapfly.',
  }),
  scrapingant: msg({
    id: 'plugin.description.scrapingant',
    message: 'Search and extract posts, contents, and pages in Scrapingant.',
  }),
  scrapingbee: msg({
    id: 'plugin.description.scrapingbee',
    message: 'Search and retrieve proxies in Scrapingbee.',
  }),
  screenshot_fyi: msg({
    id: 'plugin.description.screenshot_fyi',
    message:
      'Access and manage developer tools workflows and images & design workflows in Screenshot.fyi.',
  }),
  screenshotone: msg({
    id: 'plugin.description.screenshotone',
    message:
      'Search and retrieve developer tools workflows and images & design workflows in ScreenshotOne.',
  }),
  search_api: msg({
    id: 'plugin.description.search_api',
    message: 'Search and retrieve accounts in Search api.',
  }),
  seat_geek: msg({
    id: 'plugin.description.seat_geek',
    message: 'Search and retrieve events in Seat Geek.',
  }),
  securitytrails: msg({
    id: 'plugin.description.securitytrails',
    message: 'Search and extract assets, companies, and ips in Securitytrails.',
  }),
  segment: msg({
    id: 'plugin.description.segment',
    message: 'Create, search, and manage groups and pages in Segment.',
  }),
  segmetrics: msg({
    id: 'plugin.description.segmetrics',
    message: 'Create and manage contacts and products in Segmetrics.',
  }),
  semanticscholar: msg({
    id: 'plugin.description.semanticscholar',
    message: 'Search and retrieve releases in Semantic Scholar.',
  }),
  semrush: msg({
    id: 'plugin.description.semrush',
    message: 'Research keywords, competitors, backlinks, rankings, and website traffic.',
  }),
  sendbird: msg({
    id: 'plugin.description.sendbird',
    message: 'Create, search, and manage channels, groups, and users in Sendbird.',
  }),
  sendbird_ai_chabot: msg({
    id: 'plugin.description.sendbird_ai_chabot',
    message: 'Create, search, and manage groups and webhooks in Sendbird AI Chatbot.',
  }),
  sender: msg({
    id: 'plugin.description.sender',
    message: 'Create, search, and manage campaigns and groups in Sender.',
  }),
  sendfox: msg({
    id: 'plugin.description.sendfox',
    message: 'Create, search, and manage contacts, posts, and campaigns in Sendfox.',
  }),
  sendgrid: msg({
    id: 'plugin.description.sendgrid',
    message: 'Validate and manage ips, emails, and address in SendGrid.',
  }),
  sendlane: msg({
    id: 'plugin.description.sendlane',
    message: 'Create, search, and manage posts in Sendlane.',
  }),
  sendloop: msg({
    id: 'plugin.description.sendloop',
    message: 'Search and retrieve accounts and reports in Sendloop.',
  }),
  sendspark: msg({
    id: 'plugin.description.sendspark',
    message: 'Create, search, and manage campaigns, videos, and emails in Sendspark.',
  }),
  sensibo: msg({
    id: 'plugin.description.sensibo',
    message: 'Search and retrieve internet of things workflows in Sensibo.',
  }),
  sentry: msg({
    id: 'plugin.description.sentry',
    message: 'Track errors, inspect issues, manage releases, and monitor projects.',
  }),
  seqera: msg({
    id: 'plugin.description.seqera',
    message: 'Validate and manage events, pipelines, and status in Seqera.',
  }),
  serpapi: msg({
    id: 'plugin.description.serpapi',
    message: 'Search web, shopping, maps, news, images, and local results.',
  }),
  serpdog: msg({
    id: 'plugin.description.serpdog',
    message: 'Access and manage ai web scraping workflows and developer tools workflows in Serpdog.',
  }),
  serphouse: msg({
    id: 'plugin.description.serphouse',
    message: 'Create, search, and manage schedules, accounts, and locations in Serphouse.',
  }),
  serply: msg({
    id: 'plugin.description.serply',
    message: 'Search and retrieve images in Serply.',
  }),
  serveravatar: msg({
    id: 'plugin.description.serveravatar',
    message:
      'Create, search, and manage developer tools workflows and server monitoring workflows in Serveravatar.',
  }),
  servicem8: msg({
    id: 'plugin.description.servicem8',
    message: 'Create, search, and manage jobs, notes, and payments in Servicem8.',
  }),
  servicenow: msg({
    id: 'plugin.description.servicenow',
    message: 'Create, search, and manage incidents, tables, and attachments in ServiceNow.',
  }),
  sevdesk: msg({
    id: 'plugin.description.sevdesk',
    message: 'Generate and manage contacts, accounts, and invoices in Sevdesk.',
  }),
  share_point: msg({
    id: 'plugin.description.share_point',
    message: 'Validate and manage contents, sites, and files in SharePoint.',
  }),
  sharepoint_graph: msg({
    id: 'plugin.description.sharepoint_graph',
    message: 'Search and extract sites, contents, and pages in SharePoint Graph.',
  }),
  shipday: msg({
    id: 'plugin.description.shipday',
    message: 'Create, search, and manage orders in Shipday.',
  }),
  shipengine: msg({
    id: 'plugin.description.shipengine',
    message: 'Validate and manage accounts, webhooks, and images in Shipengine.',
  }),
  shippo: msg({
    id: 'plugin.description.shippo',
    message: 'Validate and manage accounts, address, and users in Shippo.',
  }),
  shopify: msg({
    id: 'plugin.description.shopify',
    message: 'Manage products, orders, customers, inventory, and store operations.',
  }),
  short_io: msg({
    id: 'plugin.description.short_io',
    message: 'Generate and manage posts and folders in Short Io.',
  }),
  short_menu: msg({
    id: 'plugin.description.short_menu',
    message: 'Create, search, and manage url shortener workflows in Short Menu.',
  }),
  shortcut: msg({
    id: 'plugin.description.shortcut',
    message: 'Manage stories, epics, iterations, teams, and software projects.',
  }),
  shorten_rest: msg({
    id: 'plugin.description.shorten_rest',
    message: 'Create, search, and manage url shortener workflows in Shorten.REST.',
  }),
  shortpixel: msg({
    id: 'plugin.description.shortpixel',
    message: 'Create, search, and manage images and status in Shortpixel.',
  }),
  shotstack: msg({
    id: 'plugin.description.shotstack',
    message: 'Create, search, and manage status, assets, and posts in Shotstack.',
  }),
  sidetracker: msg({
    id: 'plugin.description.sidetracker',
    message:
      'Generate and manage analytics workflows and marketing automation workflows in Sidetracker.',
  }),
  signaturely: msg({
    id: 'plugin.description.signaturely',
    message: 'Create, search, and manage folders, documents, and teams in Signaturely.',
  }),
  signpath: msg({
    id: 'plugin.description.signpath',
    message:
      'Search and retrieve security & identity tools workflows and developer tools workflows in Signpath.',
  }),
  signwell: msg({
    id: 'plugin.description.signwell',
    message: 'Create, search, and manage documents and webhooks in Signwell.',
  }),
  similarweb_digitalrank_api: msg({
    id: 'plugin.description.similarweb_digitalrank_api',
    message: 'Search and retrieve status and subscriptions in SimilarWeb Digital Rank API.',
  }),
  simla_com: msg({
    id: 'plugin.description.simla_com',
    message: 'Create, search, and manage customers, orders, and payments in Simla.com.',
  }),
  simple_analytics: msg({
    id: 'plugin.description.simple_analytics',
    message: 'Create, search, and manage events in Simple Analytics.',
  }),
  simplekpi: msg({
    id: 'plugin.description.simplekpi',
    message: 'Create, search, and manage groups and users in Simplekpi.',
  }),
  simplero: msg({
    id: 'plugin.description.simplero',
    message: 'Create, search, and manage contacts, emails, and requests in Simplero.',
  }),
  simplesat: msg({
    id: 'plugin.description.simplesat',
    message: 'Create, search, and manage customers, members, and teams in Simplesat.',
  }),
  sitespeakai: msg({
    id: 'plugin.description.sitespeakai',
    message: 'Search and retrieve users in Sitespeakai.',
  }),
  skyfire: msg({
    id: 'plugin.description.skyfire',
    message:
      'Create, search, and manage ai agents workflows and payment processing workflows in Skyfire.',
  }),
  slack: msg({
    id: 'plugin.description.slack',
    message: 'Search conversations, send messages, and manage channels and members.',
  }),
  slackbot: msg({
    id: 'plugin.description.slackbot',
    message: 'Send Slack messages and manage channel conversations as a bot.',
  }),
  slite: msg({
    id: 'plugin.description.slite',
    message: 'Validate and manage notes and users in Slite.',
  }),
  smartproxy: msg({
    id: 'plugin.description.smartproxy',
    message: 'Generate and manage proxy endpoints, ports, and network access.',
  }),
  sms_alert: msg({
    id: 'plugin.description.sms_alert',
    message: 'Generate and manage alerts, posts, and groups in SMS Alert.',
  }),
  smtp2go: msg({
    id: 'plugin.description.smtp2go',
    message: 'Create, search, and manage emails, webhooks, and ips in Smtp2go.',
  }),
  smugmug: msg({
    id: 'plugin.description.smugmug',
    message: 'Search and retrieve users, images, and folders in SmugMug.',
  }),
  snapchat: msg({
    id: 'plugin.description.snapchat',
    message: 'Validate and manage ads, campaigns, and products in Snapchat.',
  }),
  snowflake: msg({
    id: 'plugin.description.snowflake',
    message: 'Query data, manage warehouses, and inspect database resources.',
  }),
  snowflake_basic: msg({
    id: 'plugin.description.snowflake_basic',
    message: 'Search and retrieve tables in Snowflake Basic.',
  }),
  softr: msg({
    id: 'plugin.description.softr',
    message: 'Create, search, and manage tables, databases, and records in Softr.',
  }),
  solcast: msg({
    id: 'plugin.description.solcast',
    message: 'Create, search, and manage sites and posts in Solcast.',
  }),
  soundcloud: msg({
    id: 'plugin.description.soundcloud',
    message: 'Play, upload, organize, and manage tracks, playlists, and profiles.',
  }),
  sourcegraph: msg({
    id: 'plugin.description.sourcegraph',
    message: 'Create, search, and manage repositories, files, and sites in Sourcegraph.',
  }),
  specific: msg({
    id: 'plugin.description.specific',
    message: 'Create, search, and manage companies, users, and conversations in Specific.',
  }),
  splitwise: msg({
    id: 'plugin.description.splitwise',
    message: 'Create, search, and manage groups, users, and comments in Splitwise.',
  }),
  spoki: msg({
    id: 'plugin.description.spoki',
    message: 'Generate and manage contacts, roles, and accounts in Spoki.',
  }),
  spondyr: msg({
    id: 'plugin.description.spondyr',
    message: 'Create, search, and manage transactions, events, and status in Spondyr.',
  }),
  spotify: msg({
    id: 'plugin.description.spotify',
    message: 'Create, search, and manage users and images in Spotify.',
  }),
  spotlightr: msg({
    id: 'plugin.description.spotlightr',
    message: 'Create, search, and manage videos and groups in Spotlightr.',
  }),
  square: msg({
    id: 'plugin.description.square',
    message: 'Create, search, and manage customers, locations, and webhooks in Square.',
  }),
  sslmate_cert_spotter_api: msg({
    id: 'plugin.description.sslmate_cert_spotter_api',
    message: 'Create, search, and manage certificates and events in SSLMate Cert Spotter API.',
  }),
  stack_ai: msg({
    id: 'plugin.description.stack_ai',
    message: 'Create, search, and manage status in Stack Ai.',
  }),
  stack_exchange: msg({
    id: 'plugin.description.stack_exchange',
    message: 'Create, search, and manage users, badges, and posts in Stack Exchange.',
  }),
  stannp: msg({
    id: 'plugin.description.stannp',
    message: 'Validate and manage groups, campaigns, and accounts in Stannp.',
  }),
  starton: msg({
    id: 'plugin.description.starton',
    message: 'Create, search, and manage events and files in Starton.',
  }),
  statuscake: msg({
    id: 'plugin.description.statuscake',
    message: 'Create, search, and manage contacts and groups in Statuscake.',
  }),
  storeganise: msg({
    id: 'plugin.description.storeganise',
    message: 'Search and retrieve ecommerce workflows in Storeganise.',
  }),
  storerocket: msg({
    id: 'plugin.description.storerocket',
    message:
      'Search and retrieve ecommerce workflows and website builders workflows in Storerocket.',
  }),
  stormboard: msg({
    id: 'plugin.description.stormboard',
    message: 'Validate and manage users and accounts in Stormboard.',
  }),
  stormglass_io: msg({
    id: 'plugin.description.stormglass_io',
    message: 'Search and retrieve developer tools workflows in Stormglass Io.',
  }),
  storyblok: msg({
    id: 'plugin.description.storyblok',
    message: 'Search and retrieve contents and pages in Storyblok.',
  }),
  strava: msg({
    id: 'plugin.description.strava',
    message: 'Validate and manage activities and credentials in Strava.',
  }),
  streamtime: msg({
    id: 'plugin.description.streamtime',
    message: 'Search and retrieve roles in Streamtime.',
  }),
  stripe: msg({
    id: 'plugin.description.stripe',
    message: 'Manage payments, customers, subscriptions, invoices, and financial operations.',
  }),
  studio_by_ai21_labs: msg({
    id: 'plugin.description.studio_by_ai21_labs',
    message: 'Validate and manage status and documents in Studio By Ai21 Labs.',
  }),
  suitedash: msg({
    id: 'plugin.description.suitedash',
    message: 'Create, search, and manage companies and contacts in Suitedash.',
  }),
  supabase: msg({
    id: 'plugin.description.supabase',
    message: 'Manage databases, authentication, storage, functions, and project settings.',
  }),
  supadata: msg({
    id: 'plugin.description.supadata',
    message: 'Search and extract channels, jobs, and maps in Supadata.',
  }),
  superchat: msg({
    id: 'plugin.description.superchat',
    message: 'Create, search, and manage contacts, webhooks, and files in Superchat.',
  }),
  supersaas: msg({
    id: 'plugin.description.supersaas',
    message: 'Create, search, and manage users in Supersaas.',
  }),
  supportbee: msg({
    id: 'plugin.description.supportbee',
    message: 'Create, search, and manage tickets, users, and reports in Supportbee.',
  }),
  supportivekoala: msg({
    id: 'plugin.description.supportivekoala',
    message: 'Create, search, and manage images and users in Supportivekoala.',
  }),
  survey_monkey: msg({
    id: 'plugin.description.survey_monkey',
    message: 'Create, search, and manage contacts, folders, and users in SurveyMonkey.',
  }),
  svix: msg({
    id: 'plugin.description.svix',
    message: 'Create, search, and manage endpoints, events, and messages in Svix.',
  }),
  swaggerhub: msg({
    id: 'plugin.description.swaggerhub',
    message: 'Create, search, and manage attachments, products, and tables in Swaggerhub.',
  }),
  swarmsyncai: msg({
    id: 'plugin.description.swarmsyncai',
    message: 'Validate and manage status, cards, and payments in Swarmsyncai.',
  }),
  sympla: msg({
    id: 'plugin.description.sympla',
    message: 'Search and retrieve event management workflows in Sympla.',
  }),
  synthflow_ai: msg({
    id: 'plugin.description.synthflow_ai',
    message: 'Create, search, and manage contacts, phones, and teams in Synthflow AI.',
  }),
  taggun: msg({
    id: 'plugin.description.taggun',
    message: 'Transcribe and translate products and files in Taggun.',
  }),
  talenthr: msg({
    id: 'plugin.description.talenthr',
    message: 'Create and manage human resources workflows in Talenthr.',
  }),
  tally: msg({
    id: 'plugin.description.tally',
    message: 'Create, search, and manage forms, webhooks, and workspaces in Tally.',
  }),
  tapfiliate: msg({
    id: 'plugin.description.tapfiliate',
    message: 'Create, search, and manage groups, payments, and notes in Tapfiliate.',
  }),
  tave: msg({
    id: 'plugin.description.tave',
    message: 'Create, search, and manage jobs, leads, and events in Tave.',
  }),
  tavily: msg({
    id: 'plugin.description.tavily',
    message: 'Search the web, extract pages, and conduct focused research.',
  }),
  tavily_mcp: msg({
    id: 'plugin.description.tavily_mcp',
    message: 'Search, crawl, map, and extract current web content.',
  }),
  taxjar: msg({
    id: 'plugin.description.taxjar',
    message: 'Validate and manage transactions, orders, and customers in Taxjar.',
  }),
  teamcamp: msg({
    id: 'plugin.description.teamcamp',
    message: 'Create, search, and manage projects, tasks, and companies in Teamcamp.',
  }),
  telegram: msg({
    id: 'plugin.description.telegram',
    message: 'Create, search, and manage messages, documents, and locations in Telegram.',
  }),
  telnyx: msg({
    id: 'plugin.description.telnyx',
    message: 'Create, search, and manage channels, events, and ips in Telnyx.',
  }),
  teltel: msg({
    id: 'plugin.description.teltel',
    message: 'Create, search, and manage status, users, and accounts in Teltel.',
  }),
  templated: msg({
    id: 'plugin.description.templated',
    message: 'Create, search, and manage folders and accounts in Templated.',
  }),
  test_app: msg({
    id: 'plugin.description.test_app',
    message: 'Run Composio test actions for integration validation.',
  }),
  text_to_pdf: msg({
    id: 'plugin.description.text_to_pdf',
    message: 'Convert text and HTML content into PDF documents.',
  }),
  textcortex: msg({
    id: 'plugin.description.textcortex',
    message: 'Transcribe and translate emails, posts, and products in Textcortex.',
  }),
  textit: msg({
    id: 'plugin.description.textit',
    message: 'Create, search, and manage campaigns, contacts, and groups in Textit.',
  }),
  textrazor: msg({
    id: 'plugin.description.textrazor',
    message: 'Search and extract accounts and contents in TextRazor.',
  }),
  thanks_io: msg({
    id: 'plugin.description.thanks_io',
    message: 'Create, search, and manage orders, address, and accounts in Thanks.io.',
  }),
  the_odds_api: msg({
    id: 'plugin.description.the_odds_api',
    message: 'Search and retrieve events in The Odds API.',
  }),
  ticketmaster: msg({
    id: 'plugin.description.ticketmaster',
    message: 'Search and retrieve events, images, and maps in Ticketmaster.',
  }),
  ticktick: msg({
    id: 'plugin.description.ticktick',
    message: 'Create, search, and manage projects, tasks, and users in Ticktick.',
  }),
  tidy: msg({
    id: 'plugin.description.tidy',
    message: 'Create, search, and manage address and bookings in Tidy.',
  }),
  tiktok: msg({
    id: 'plugin.description.tiktok',
    message: 'Create, search, and manage videos, posts, and status in Tiktok.',
  }),
  timecamp: msg({
    id: 'plugin.description.timecamp',
    message:
      'Search and retrieve time tracking software workflows and project management workflows in TimeCamp.',
  }),
  timelinesai: msg({
    id: 'plugin.description.timelinesai',
    message: 'Create, search, and manage webhooks, files, and messages in TimelinesAI.',
  }),
  timelink: msg({
    id: 'plugin.description.timelink',
    message:
      'Create and manage time tracking software workflows and productivity workflows in Timelink.',
  }),
  timely: msg({
    id: 'plugin.description.timely',
    message: 'Create, search, and manage users, webhooks, and projects in Timely.',
  }),
  tinyfish_mcp: msg({
    id: 'plugin.description.tinyfish_mcp',
    message: 'Automate websites, run browser tasks, and inspect execution progress.',
  }),
  tinypng: msg({
    id: 'plugin.description.tinypng',
    message: 'Search and retrieve images in TinyPNG.',
  }),
  tinyurl: msg({
    id: 'plugin.description.tinyurl',
    message:
      'Create, search, and manage url shortener workflows and marketing workflows in Tinyurl.',
  }),
  tisane: msg({
    id: 'plugin.description.tisane',
    message:
      'Search and extract artificial intelligence workflows and ai safety compliance detection workflows in Tisane.',
  }),
  tldv: msg({
    id: 'plugin.description.tldv',
    message: 'Create, search, and manage meetings in Tldv.',
  }),
  todoist: msg({
    id: 'plugin.description.todoist',
    message: 'Create, search, and manage tasks, projects, and workspaces in Todoist.',
  }),
  toggl: msg({
    id: 'plugin.description.toggl',
    message: 'Create, search, and manage users, projects, and workspaces in Toggl.',
  }),
  token_metrics: msg({
    id: 'plugin.description.token_metrics',
    message:
      'Search and retrieve analytics workflows and artificial intelligence workflows in Token Metrics.',
  }),
  tomba: msg({
    id: 'plugin.description.tomba',
    message: 'Create, search, and manage status in Tomba.',
  }),
  tomtom: msg({
    id: 'plugin.description.tomtom',
    message: 'Create, search, and manage maps, incidents, and status in Tomtom.',
  }),
  toneden: msg({
    id: 'plugin.description.toneden',
    message: 'Validate and manage attachments, campaigns, and users in Toneden.',
  }),
  tpscheck: msg({
    id: 'plugin.description.tpscheck',
    message: 'Search and retrieve phones in Tpscheck.',
  }),
  trello: msg({
    id: 'plugin.description.trello',
    message: 'Create and organize boards, lists, cards, members, and checklists.',
  }),
  triggercmd: msg({
    id: 'plugin.description.triggercmd',
    message:
      'Create, search, and manage developer tools workflows and server monitoring workflows in Triggercmd.',
  }),
  tripadvisor: msg({
    id: 'plugin.description.tripadvisor',
    message: 'Search and retrieve locations in Tripadvisor.',
  }),
  tripadvisor_content_api: msg({
    id: 'plugin.description.tripadvisor_content_api',
    message: 'Search and retrieve contents and locations in TripAdvisor Content API.',
  }),
  truvera: msg({
    id: 'plugin.description.truvera',
    message: 'Validate and manage webhooks and credentials in Truvera.',
  }),
  turbot_pipes: msg({
    id: 'plugin.description.turbot_pipes',
    message: 'Create, search, and manage users, workspaces, and pipelines in Turbot Pipes.',
  }),
  turso: msg({
    id: 'plugin.description.turso',
    message: 'Validate and manage databases workflows in Turso.',
  }),
  twelve_data: msg({
    id: 'plugin.description.twelve_data',
    message: 'Create, search, and manage ads, calendars, and schedules in Twelve Data.',
  }),
  twitter: msg({
    id: 'plugin.description.twitter',
    message: 'Publish posts, search conversations, and manage followers and lists.',
  }),
  twocaptcha: msg({
    id: 'plugin.description.twocaptcha',
    message: 'Create, search, and manage reports, images, and requests in Twocaptcha.',
  }),
  typeform: msg({
    id: 'plugin.description.typeform',
    message: 'Create, search, and manage forms, workspaces, and images in Typeform.',
  }),
  typefully: msg({
    id: 'plugin.description.typefully',
    message: 'Create, search, and manage schedules, status, and users in Typefully.',
  }),
  typless: msg({
    id: 'plugin.description.typless',
    message: 'Create, search, and manage documents in Typless.',
  }),
  u301: msg({
    id: 'plugin.description.u301',
    message: 'Create, search, and manage url shortener workflows in U301.',
  }),
  unione: msg({
    id: 'plugin.description.unione',
    message: 'Validate and manage emails, events, and webhooks in Unione.',
  }),
  unisender: msg({
    id: 'plugin.description.unisender',
    message: 'Create, search, and manage contacts, emails, and notes in Unisender.',
  }),
  uniswap_api: msg({
    id: 'plugin.description.uniswap_api',
    message: 'Search and retrieve status in Uniswap Api.',
  }),
  updown_io: msg({
    id: 'plugin.description.updown_io',
    message: 'Search and retrieve server monitoring workflows in Updown.io.',
  }),
  uploadcare: msg({
    id: 'plugin.description.uploadcare',
    message: 'Create, search, and manage files, status, and groups in Uploadcare.',
  }),
  uptimerobot: msg({
    id: 'plugin.description.uptimerobot',
    message: 'Monitor and manage maintenances, status, and pages in Uptimerobot.',
  }),
  userflow: msg({
    id: 'plugin.description.userflow',
    message: 'Create, search, and manage contents, groups, and users in Userflow.',
  }),
  userlist: msg({
    id: 'plugin.description.userlist',
    message: 'Create and manage companies in Userlist.',
  }),
  v0: msg({
    id: 'plugin.description.v0',
    message: 'Create, search, and manage projects, users, and messages in V0.',
  }),
  vapi: msg({
    id: 'plugin.description.vapi',
    message: 'Create, search, and manage phones, files, and sessions in Vapi.',
  }),
  vectorshift: msg({
    id: 'plugin.description.vectorshift',
    message: 'Create, search, and manage pipelines in Vectorshift.',
  }),
  veo: msg({
    id: 'plugin.description.veo',
    message: 'Generate, track, and download videos with native audio.',
  }),
  vercel: msg({
    id: 'plugin.description.vercel',
    message: 'Validate and manage projects, records, and releases in Vercel.',
  }),
  verifiedemail: msg({
    id: 'plugin.description.verifiedemail',
    message: 'Validate and manage emails, files, and status in Verifiedemail.',
  }),
  veriphone: msg({
    id: 'plugin.description.veriphone',
    message: 'Validate and manage phones in Veriphone.',
  }),
  vestaboard: msg({
    id: 'plugin.description.vestaboard',
    message: 'Create, search, and manage messages and subscriptions in Vestaboard.',
  }),
  virustotal: msg({
    id: 'plugin.description.virustotal',
    message: 'Create, search, and manage reports, files, and address in Virustotal.',
  }),
  waboxapp: msg({
    id: 'plugin.description.waboxapp',
    message: 'Access and manage events, webhooks, and messages in Waboxapp.',
  }),
  wachete: msg({
    id: 'plugin.description.wachete',
    message: 'Create, search, and manage folders and contents in Wachete.',
  }),
  waiverfile: msg({
    id: 'plugin.description.waiverfile',
    message: 'Search and retrieve events and sites in Waiverfile.',
  }),
  wakatime: msg({
    id: 'plugin.description.wakatime',
    message: 'Search and retrieve users and status in WakaTime.',
  }),
  wati: msg({
    id: 'plugin.description.wati',
    message: 'Create, search, and manage contacts, messages, and sessions in Wati.',
  }),
  weathermap: msg({
    id: 'plugin.description.weathermap',
    message: 'Retrieve current weather, forecasts, air quality, and location data.',
  }),
  webex: msg({
    id: 'plugin.description.webex',
    message: 'Create, search, and manage teams, messages, and webhooks in Webex.',
  }),
  webflow: msg({
    id: 'plugin.description.webflow',
    message: 'Create, search, and manage collections, assets, and orders in Webflow.',
  }),
  webscraper_io: msg({
    id: 'plugin.description.webscraper_io',
    message: 'Create, search, and manage accounts in Webscraper io.',
  }),
  webscraping_ai: msg({
    id: 'plugin.description.webscraping_ai',
    message: 'Search and extract accounts in WebScraping.AI.',
  }),
  webvizio: msg({
    id: 'plugin.description.webvizio',
    message:
      'Search and retrieve project management workflows and team collaboration workflows in Webvizio.',
  }),
  whatsapp: msg({
    id: 'plugin.description.whatsapp',
    message: 'Validate and manage messages, phones, and accounts in WhatsApp.',
  }),
  whautomate: msg({
    id: 'plugin.description.whautomate',
    message: 'Create, search, and manage contacts and accounts in Whautomate.',
  }),
  whoisfreaks: msg({
    id: 'plugin.description.whoisfreaks',
    message: 'Search and retrieve ips, certificates, and companies in Whoisfreaks.',
  }),
  whop: msg({
    id: 'plugin.description.whop',
    message: 'Create, search, and manage companies, files, and users in Whop.',
  }),
  winston_ai: msg({
    id: 'plugin.description.winston_ai',
    message: 'Access and manage ai safety compliance detection workflows in Winston AI.',
  }),
  wisepops: msg({
    id: 'plugin.description.wisepops',
    message: 'Create, search, and manage webhooks and users in Wisepops.',
  }),
  wit_ai: msg({
    id: 'plugin.description.wit_ai',
    message: 'Create, search, and manage keywords, messages, and roles in Wit.ai.',
  }),
  wix: msg({
    id: 'plugin.description.wix',
    message: 'Generate and manage members, groups, and contents in Wix.',
  }),
  wix_mcp: msg({
    id: 'plugin.description.wix_mcp',
    message: 'Manage Wix sites, business features, content, and developer integrations.',
  }),
  wiza: msg({
    id: 'plugin.description.wiza',
    message: 'Search and retrieve sales & crm workflows and contact management workflows in Wiza.',
  }),
  wolfram_alpha_api: msg({
    id: 'plugin.description.wolfram_alpha_api',
    message:
      'Validate and manage developer tools workflows and analytics workflows in Wolfram Alpha Api.',
  }),
  woodpecker_co: msg({
    id: 'plugin.description.woodpecker_co',
    message: 'Create, search, and manage campaigns and webhooks in Woodpecker Co.',
  }),
  workable: msg({
    id: 'plugin.description.workable',
    message: 'Create, search, and manage posts, accounts, and members in Workable.',
  }),
  workday: msg({
    id: 'plugin.description.workday',
    message: 'Validate and manage jobs, contacts, and address in Workday.',
  }),
  workiom: msg({
    id: 'plugin.description.workiom',
    message: 'Create, search, and manage records in Workiom.',
  }),
  worksnaps: msg({
    id: 'plugin.description.worksnaps',
    message: 'Create, search, and manage projects, tasks, and users in Worksnaps.',
  }),
  world_news_api: msg({
    id: 'plugin.description.world_news_api',
    message: 'Search and extract news & lifestyle workflows in World news api.',
  }),
  wrike: msg({
    id: 'plugin.description.wrike',
    message: 'Manage projects, tasks, folders, users, and team workflows.',
  }),
  writer: msg({
    id: 'plugin.description.writer',
    message: 'Transcribe and translate files and contents in Writer.',
  }),
  xata: msg({
    id: 'plugin.description.xata',
    message: 'Create, search, and manage projects in Xata.',
  }),
  xero: msg({
    id: 'plugin.description.xero',
    message: 'Validate and manage invoices, notes, and orders in Xero.',
  }),
  y_gy: msg({
    id: 'plugin.description.y_gy',
    message: 'Create, search, and manage users in Y gy.',
  }),
  yandex: msg({
    id: 'plugin.description.yandex',
    message: 'Search and retrieve accounts and status in Yandex.',
  }),
  yelp: msg({
    id: 'plugin.description.yelp',
    message: 'Search and retrieve events, phones, and reviews in Yelp.',
  }),
  ynab: msg({
    id: 'plugin.description.ynab',
    message: 'Create, search, and manage transactions, accounts, and users in YNAB.',
  }),
  yousearch: msg({
    id: 'plugin.description.yousearch',
    message: 'Search and retrieve artificial intelligence workflows in You.com.',
  }),
  youtube: msg({
    id: 'plugin.description.youtube',
    message: 'Search videos, manage channels and playlists, and publish content.',
  }),
  zendesk: msg({
    id: 'plugin.description.zendesk',
    message: 'Validate and manage tickets, users, and groups in Zendesk.',
  }),
  zenrows: msg({
    id: 'plugin.description.zenrows',
    message: 'Search and extract status, products, and sessions in ZenRows.',
  }),
  zenserp: msg({
    id: 'plugin.description.zenserp',
    message: 'Search and retrieve images, products, and status in Zenserp.',
  }),
  zep: msg({
    id: 'plugin.description.zep',
    message: 'Create, search, and manage users, sessions, and groups in Zep.',
  }),
  zeplin: msg({
    id: 'plugin.description.zeplin',
    message: 'Create, search, and manage projects in Zeplin.',
  }),
  zerobounce: msg({
    id: 'plugin.description.zerobounce',
    message: 'Validate and manage files, emails, and status in Zerobounce.',
  }),
  zixflow: msg({
    id: 'plugin.description.zixflow',
    message: 'Create, search, and manage reports, campaigns, and emails in Zixflow.',
  }),
  zoho: msg({
    id: 'plugin.description.zoho',
    message: 'Manage business records, communications, projects, and customer workflows.',
  }),
  zoho_bigin: msg({
    id: 'plugin.description.zoho_bigin',
    message: 'Create, search, and manage records, attachments, and jobs in Zoho Bigin.',
  }),
  zoho_books: msg({
    id: 'plugin.description.zoho_books',
    message: 'Create, search, and manage invoices, contacts, and orders in Zoho Books.',
  }),
  zoho_desk: msg({
    id: 'plugin.description.zoho_desk',
    message: 'Create, search, and manage tickets, contacts, and attachments in Zoho Desk.',
  }),
  zoho_inventory: msg({
    id: 'plugin.description.zoho_inventory',
    message: 'Create, search, and manage invoices, contacts, and emails in Zoho Inventory.',
  }),
  zoho_invoice: msg({
    id: 'plugin.description.zoho_invoice',
    message: 'Create, search, and manage invoices, contacts, and payments in Zoho Invoice.',
  }),
  zoho_mail: msg({
    id: 'plugin.description.zoho_mail',
    message: 'Create, search, and manage groups, emails, and users in Zoho Mail.',
  }),
  zoom: msg({
    id: 'plugin.description.zoom',
    message: 'Create meetings, webinars, whiteboards, and manage participants and recordings.',
  }),
  zoominfo: msg({
    id: 'plugin.description.zoominfo',
    message: 'Find and enrich companies, contacts, and locations in Zoominfo.',
  }),
  zulip: msg({
    id: 'plugin.description.zulip',
    message: 'Create, search, and manage messages, users, and channels in Zulip.',
  }),
  zylvie: msg({
    id: 'plugin.description.zylvie',
    message: 'Create, search, and manage webhooks, products, and users in Zylvie.',
  }),
  zyte_api: msg({
    id: 'plugin.description.zyte_api',
    message: 'Scrape websites, extract structured data, and monitor service status.',
  }),
};

export interface PluginDescriptionFormatter {
  _(descriptor: MessageDescriptor): string;
}

export function getPluginDescription(
  item: Pick<ComposioIntegrationItem, 'id' | 'description'>,
  i18n: PluginDescriptionFormatter,
): string {
  const descriptor = PLUGIN_DESCRIPTION_I18N[item.id];
  return descriptor ? i18n._(descriptor) : item.description;
}
