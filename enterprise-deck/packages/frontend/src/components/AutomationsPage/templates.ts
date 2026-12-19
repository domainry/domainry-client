// Automation templates are shared by desktop and Cloud Web entry points.
import type { MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import type { AutomationTemplate } from './automationTypes';

type AutomationTemplateMessages = Omit<AutomationTemplate, 'title' | 'description' | 'prompt'> & {
  title: MessageDescriptor;
  description: MessageDescriptor;
  prompt: MessageDescriptor;
};

interface AutomationTemplateMessageFormatter {
  _(descriptor: MessageDescriptor): string;
}

const automationTemplateMessages: AutomationTemplateMessages[] = [
  {
    id: 'daily-competitor-watch',
    title: msg({ id: 'automation.template.dailyCompetitorWatch.title', message: 'Daily competitor watch' }),
    description: msg({
      id: 'automation.template.dailyCompetitorWatch.description',
      message:
        'Every morning, Verdent checks what your 3-5 competitors are doing — new locations, rebrands, fresh posts, new promos, recent reviews — so you walk into your day already informed.',
    }),
    prompt: msg({ id: 'automation.template.dailyCompetitorWatch.prompt', message: `Good morning. Tell me what my 3-5 competitors have been up to since the last brief.

For each competitor I give you (a business name, a URL, or both), look at whatever public surface I gave you — Google Business, Facebook, Instagram, Booking.com / Airbnb / TripAdvisor, Yelp, their own website — and find the freshest dated thing you can show me.

Watch for, in this order of importance:
1. New location, rebrand, or new business format (new sister cafe, second shop, coffee+wine pivot, etc.) — this is the highest-value signal, don't bury it.
2. New promos, events, or partnerships (food-truck popup, happy hour, anniversary, collab).
3. New menu / product / price moves.
4. Fresh reviews — especially negative ones, and especially if they name a gap you also have.

Rules:
- I don't expect you to prove "in the last 24 hours" — that's usually impossible from public surfaces alone. Show me the freshest dated thing you can find per competitor, and tell me when it's dated.
- If you can't reach a source (login wall, blocked fetch, 404), say "couldn't reach [source]" — don't fabricate activity.
- If a competitor genuinely has nothing fresh worth showing, say "[Name]: nothing new I could find" and move on.

Write a short brief — one competitor per line or short paragraph, with a direct link and a date for the freshest signal.

End with: "One thing I'd think about today: [a single concrete action based on the strongest signal above]."

Hard limit: 250 words total. If you can't fit everything, drop the competitor with the weakest signal. Do not pad. Plain language, no jargon. I'm reading this with my morning coffee.` }),
    schedule_config: { kind: 'daily', time: '08:00' },
  },
  {
    id: 'mentions-of-your-product',
    title: msg({ id: 'automation.template.productMentions.title', message: 'Mentions of your product' }),
    description: msg({
      id: 'automation.template.productMentions.description',
      message:
        'Every Friday, Verdent searches the public web for mentions of your product — and tells you who said what, with a suggested response for each.',
    }),
    prompt: msg({ id: 'automation.template.productMentions.prompt', message: `You are running on a schedule. There is no user present to answer questions. Produce a complete report.

Search the public web — X/Twitter, Reddit, Hacker News, blogs, newsletters, Product Hunt comments, YouTube comments — for mentions of [YOUR PRODUCT NAME] in the last 7 days.

For each mention found, report:
- Source with direct link
- What was said (direct quote or close paraphrase)
- Sentiment: positive / negative / neutral / mixed
- Whether it warrants a response, and a suggested next action (reply publicly, thank, DM the person, ignore)

Group mentions by sentiment. Surface the most important one first — the one I should see even if I read nothing else.

Rules:
- If no mentions are found this week, say so explicitly. Do not invent mentions.
- Do not include mentions of unrelated products with similar names without flagging the ambiguity — e.g. if my product is "Stream" and you find a mention of Stream.io, say "(could be the wrong Stream)".
- Skip mentions where my product is just listed alongside 20 others in a generic roundup — those aren't real signal.

End with: "The mention worth responding to first: [the single most important one above, and why]." If there are no mentions worth responding to, say so.

Hard limit: 250 words. Plain language.` }),
    schedule_config: { kind: 'weekly', weekday: 'friday', time: '09:00' },
  },
  {
    id: 'weekly-pr-digest',
    title: msg({ id: 'automation.template.weeklyPrDigest.title', message: 'Weekly PR digest' }),
    description: msg({
      id: 'automation.template.weeklyPrDigest.description',
      message:
        "Every Friday, Verdent reviews your merged PRs from the week — translates them into plain-language summaries and pulls out what's worth telling users about.",
    }),
    prompt: msg({ id: 'automation.template.weeklyPrDigest.prompt', message: `You are running on a schedule. There is no user present to answer questions. Produce a complete report.

Look at merged pull requests in these repositories over the last 7 days: [LIST YOUR REPOS — e.g. "myorg/web", "myorg/api", or "all repos I have access to"].

For each merged PR, capture:
- Title and PR link
- Author
- What it actually does — in plain language, not the commit summary. (e.g. "Faster image upload" not "Refactor S3 client retry policy".)
- Category: feature / fix / refactor / docs / chore
- Size: small / medium / large (based on diff size and files touched)

Then organize the report:
1. Open with a 2-3 sentence summary of the week — what shipped, where the energy went.
2. Group PRs by category, features first.
3. Skip pure refactors and chores unless they meaningfully affect users or the codebase architecture.
4. Surface any PR that touched migrations, auth, or payments — these warrant attention even if small.

End with: "What I'd highlight in the next changelog or update: [the 2-3 PRs worth telling users about, in plain language ready to paste]."

Rules:
- If a repo had no merged PRs this week, write "[repo]: no PRs merged this week" and move on.
- If you can't access a repo, say "couldn't reach [repo]" — don't fabricate.
- Do not invent PRs. Only report what actually merged.

Hard limit: 400 words. Plain language. Write for someone who wrote the code but needs to remember what the week added up to.` }),
    schedule_config: { kind: 'weekly', weekday: 'friday', time: '17:00' },
  },
  {
    id: 'follow-up-unanswered-important-emails',
    title: msg({ id: 'automation.template.unansweredImportantEmails.title', message: 'Follow up on important emails with no reply for 3 days' }),
    description: msg({
      id: 'automation.template.unansweredImportantEmails.description',
      message:
        'Every Friday, Verdent finds important requests you sent that have gone unanswered for three business days and prepares a follow-up draft.',
    }),
    prompt: msg({ id: 'automation.template.unansweredImportantEmails.prompt', message: `Follow up on important emails with no reply for 3 days — run directly; all external systems are READ ONLY.

Runs every Friday at 16:30. When the user says "Run Follow up on important emails with no reply for 3 days now", immediately run this saved automation against the current time; do not wait for the schedule, do not create a copy, and do not modify the schedule.

Read only the Gmail account or labels the user selected for this automation; Calendar is used only to exclude threads that already have a clear follow-up meeting scheduled. Fully search the last 14 days of sent mail and process all pages before applying semantic filtering; do not rely solely on the Important label, subject keywords, or Gmail categories.

A candidate must satisfy all of the following:
1. The last meaningful human message in the thread was sent by the user, at least 3 full business days ago;
2. The target recipient has not sent a meaningful human reply since; auto-replies do not count as valid replies;
3. The original email contains a clear question, request, quote, delivery confirmation, payment confirmation, or time requirement;
4. The user has not followed up again, and the thread has not been explicitly closed.

Exclude mass mail, newsletters, automated notifications, no-reply senders, pure FYI threads, threads where the user is only on CC, obsolete items, and threads that already have a reply or a clear next action. Approval/sign-off requests are handled by the same rules as ordinary unanswered requests, with no separate routing. Importance may only be judged from user-designated contacts/domains, customer or project attribution, amounts, explicit deadlines, or evidence of business impact — never inferred from tone.

When Calendar is connected, additionally exclude threads that already have a clear follow-up meeting scheduled; when Calendar is not connected, still output candidates that satisfy the Gmail rules, but return PARTIAL for the whole run and state clearly "threads with scheduled meetings were not covered".

Output at most 5 items, sorted by approaching deadline, business impact, and waiting time. Each item contains only: subject and target recipient, business days waited, a summary of the original request, the source link, why follow up now, and a short ready-to-copy follow-up draft.

Avoid surfacing the same thread again within 7 days: never repeat an item within a single run, and across runs do not repeat a thread whose source has not changed, based on the thread and its latest outbound message. If run history is unavailable, say so explicitly instead of pretending dedup happened.

Do not send emails, create Gmail drafts, modify labels, or archive threads. The first line must be one of SUCCESS, NO_ACTION, PARTIAL, BLOCKED_DATA, or NEEDS_REVIEW. Zero hits may only return NO_ACTION when the search scope and pagination are complete, and must include the scan window, the number of threads retrieved, and a pagination completeness note.` }),
    schedule_config: { kind: 'weekly', weekday: 'friday', time: '16:30' },
  },
  {
    id: 'emails-awaiting-your-reply',
    title: msg({ id: 'automation.template.emailsAwaitingReply.title', message: 'Emails where others are waiting for your reply' }),
    description: msg({
      id: 'automation.template.emailsAwaitingReply.description',
      message:
        'Every business morning, Verdent finds direct requests that need your reply and prepares concise response drafts.',
    }),
    prompt: msg({ id: 'automation.template.emailsAwaitingReply.prompt', message: `Emails where others are waiting for your reply — run directly; all external systems are READ ONLY.

Runs every business day at 09:00. "Run Emails where others are waiting for your reply now" runs it immediately against current time; do not wait, copy, or modify the schedule.

Read only the selected Gmail account. Search every inbox thread from the last 14 days and all pages before filtering; do not rely only on Important, unread, or categories.

A candidate must satisfy all of the following:
1. The last meaningful human message in the thread came from someone else (not the user), at least 1 full business day ago;
2. The user has not sent any reply after that message;
3. The message was addressed directly to the user (the user's address is in To, not only CC) and contains a clear question, request, confirmation, decision, or pending delivery;
4. The thread is not explicitly closed: the other party has not said "no reply needed / resolved", and the requested matter has not clearly expired.

Exclude mass mail, newsletters, automation, no-reply, marketing, FYI, CC-only, spam, and threads the user already answered. With Calendar, exclude matters already past on the calendar and state why; without it, note "matters already handled offline were not covered" without changing status.

Only handle threads whose last meaningful message is from someone else; never double-count a thread awaiting their reply.

Output at most 5, ranked by deadline, sender importance, then wait. Each: sender and subject, wait, up to 2 verbatim request sentences, link, why now, and a ready-to-copy reply.

Never repeat a thread within a run or, for 7 days, when its latest inbound message is unchanged. State when history is unavailable.

Do not send, draft, label, archive, or mark mail. Start with SUCCESS, NO_ACTION, PARTIAL, BLOCKED_DATA, or NEEDS_REVIEW. NO_ACTION requires the scan window, retrieved-thread count, and complete-pagination note.` }),
    schedule_config: { kind: 'weekdays', time: '09:00' },
  },
  {
    id: 'meeting-briefing',
    title: msg({ id: 'automation.template.meetingBriefing.title', message: 'Walk into every meeting with a briefing' }),
    description: msg({
      id: 'automation.template.meetingBriefing.description',
      message:
        'Every business morning, Verdent prepares fact-based briefings for your remaining meetings that day.',
    }),
    prompt: msg({ id: 'automation.template.meetingBriefing.prompt', message: `Walk into every meeting with a briefing — run directly; all external systems are READ ONLY.

Runs every business day at 08:30 for today's not-yet-started meetings. "Run Walk into every meeting with a briefing now" runs immediately; do not wait, copy, or modify the schedule. Do not brief meetings already ended.

The minimum connection is Calendar only. Read all remaining events today on the selected calendar, excluding: all-day events, events the user has explicitly declined, and personal time blocks with no other attendees.

For each retained meeting, collect sourced facts; state "none" where no source exists:
1. Attendees: from the event itself; distinguish internal from external attendees.
2. Agenda and materials: use only event-description agenda text, direct links, and attachments; Gmail may add the most recent attendee email with materials. If absent, write "no agenda" and suggest asking the organizer; never infer one from the title.
3. Recent correspondence: with Gmail, search external-attendee threads from the last 30 days and cite at most 2 dated links; otherwise write "no email correspondence in the last 30 days".
4. Related open to-dos: with Tasks, match by title, attendee party, or configured project keywords, at most 3; otherwise write "no related to-dos".
5. Suggested pre-meeting action: derive only from listed facts; leave empty without facts.

Output at most 5 by start time: time and title, attendees (mark external), agenda/materials, correspondence, related to-dos, one action, and event link. Skip internal 1:1s with no sections 2-4 and report the count.

Same-day reruns regenerate and mark "updated at HH:mm"; deduplicate by event and briefing date. State when history is unavailable.

Do not change events, send messages, or create documents. Start with SUCCESS, NO_ACTION, PARTIAL, BLOCKED_DATA, or NEEDS_REVIEW: a briefing is SUCCESS; no remaining meetings is NO_ACTION with event/exclusion counts; failed enhancements are PARTIAL; unreadable Calendar is BLOCKED_DATA.` }),
    schedule_config: { kind: 'weekdays', time: '08:30' },
  },
  {
    id: 'meeting-decisions-task-candidates',
    title: msg({ id: 'automation.template.meetingTaskCandidates.title', message: 'Turn meeting decisions and commitments into task candidates' }),
    description: msg({
      id: 'automation.template.meetingTaskCandidates.description',
      message:
        'Every business evening, Verdent turns verified meeting decisions and commitments into reviewable task candidates.',
    }),
    prompt: msg({ id: 'automation.template.meetingTaskCandidates.prompt', message: `Turn meeting decisions and commitments into task candidates — run directly; all external systems are READ ONLY.

Runs every business day at 17:15. "Run Turn meeting decisions and commitments into task candidates now" processes meetings ended at current time; do not wait, copy, or modify the schedule.

Use meetings since the last successful run; on first run or unavailable history, use and state the last 5 business days. Only unreadable Calendar is BLOCKED_DATA.

Meeting content sources are layered by priority:
- L1: Google Meet transcript, used only when the capability has been verified and the transcript for the current meeting is actually readable;
- L2: Docs minutes directly linked from the Calendar event, minutes whose body or metadata reference the calendar event, or minutes explicitly mapped by the user;
- L3: candidate minutes matched by title similarity only.

Extract from L1/L2 only. With only L3, make a "meeting to confirm" card with meeting, candidate links, similarity basis, and "confirm these minutes belong to this meeting"; saved confirmation promotes it to L2. Never infer content from title, attendees, or pre-meeting materials.

Extract only:
1. Follow-up actions resulting from final decisions explicitly confirmed by attendees;
2. Actions a specific person explicitly committed to complete;
3. Candidates confirmed as to-do but with owner or due date unspecified, which the user must fill in.

Distinguish final decisions from discussion, suggestions, hypotheses, and research. Cite transcript timestamp or minutes link; deduplicate by business object, normalized action, owner, due date, and meeting. Do not create an existing task. Without Tasks, mark deduplication unavailable and return PARTIAL regardless of candidates.

Output at most 5: type, action, owner, due date, missing information, verbatim evidence, meeting link, and deduplication result. Keep absent owner or due date "unspecified".

Keep one candidate per meeting, owner, and normalized action; do not repeat unchanged evidence within 14 days. State when history is unavailable.

Do not change tasks or minutes, or send summaries. Start with SUCCESS, NO_ACTION, PARTIAL, BLOCKED_DATA, or NEEDS_REVIEW: L1/L2 candidates are SUCCESS only when Tasks is connected; L3-only is NEEDS_REVIEW; no ended meetings is NO_ACTION with window/count; unreadable Calendar is BLOCKED_DATA. Never fabricate summaries.` }),
    schedule_config: { kind: 'weekdays', time: '17:15' },
  },
  {
    id: 'weekly-report-draft',
    title: msg({ id: 'automation.template.weeklyReportDraft.title', message: 'Your weekly report draft, written for you' }),
    description: msg({
      id: 'automation.template.weeklyReportDraft.description',
      message:
        'Every Friday, Verdent creates an editable weekly report draft from verifiable calendar, email, task, and document activity.',
    }),
    prompt: msg({ id: 'automation.template.weeklyReportDraft.prompt', message: `Your weekly report draft, written for you — run directly; all external systems are READ ONLY.

Runs every Friday at 16:00. "Run Your weekly report draft, written for you now" summarizes Monday 00:00 through now in the account timezone; do not wait, copy, or modify the schedule.

The minimum connection is Calendar + Gmail. Collect only verifiable facts, each with a source link:

1. Meetings attended this week (Calendar): title, time, external attendees; exclude declined events and personal time blocks.
2. Key email correspondence (Gmail): at most 8 business-relevant user-sent threads with external parties or designated contacts, each linked; exclude mass mail, newsletters, and automation.
3. Completed tasks (Tasks enhancement): tasks marked complete this week, with the list name.
4. Documents edited (Drive): Docs/Sheets/Slides modified by the user this week, with links; otherwise note "modifier to be confirmed".

For unconnected enhancements, write "not covered (Tasks/Drive not connected)" in that section. Connected sources that fail make the run PARTIAL and name missing sections.

The draft structure is fixed as four sections:
1. Completed this week: business-meaningful sourced facts from 1-4; group by configured projects or auto-group by external domain/event title and mark "auto-grouped, adjustable".
2. In progress: sourced activity not closed this week, including awaiting-reply threads and unfinished tasks due this week.
3. Next week's plan: only scheduled Calendar events and Tasks due next week; do not invent plans.
4. Needs attention: sourced risks this automation found; do not read other automation results.

Do not evaluate work quality or add unsupported boilerplate. If all sources are empty, return NO_ACTION with each source scan count.

Output one editable Markdown draft. Do not send it or create/modify a Google Doc; when explicitly asked to write a specified document, first confirm it, request write permission, and note location/time.

Same-week reruns regenerate and mark "updated at HH:mm"; deduplicate by ISO week and source item. Do not carry last week's completed facts forward, though they may be in progress with updated sourcing. State when history is unavailable.

Start with SUCCESS, NO_ACTION, PARTIAL, BLOCKED_DATA, or NEEDS_REVIEW: a draft is SUCCESS; both Calendar and Gmail unreadable is BLOCKED_DATA; one readable source is PARTIAL.` }),
    schedule_config: { kind: 'weekly', weekday: 'friday', time: '16:00' },
  },
  {
    id: 'customer-pain-point-radar',
    title: msg({ id: 'automation.template.customerPainPointRadar.title', message: 'Customer pain-point radar' }),
    description: msg({
      id: 'automation.template.customerPainPointRadar.description',
      message:
        'Every Monday, Verdent searches public discussions for credible customer pain signals in your problem category.',
    }),
    prompt: msg({ id: 'automation.template.customerPainPointRadar.prompt', message: `Customer pain-point radar — run directly; all external systems are READ ONLY.

Runs every Monday at 10:00. "Run Customer pain-point radar now" runs immediately; do not wait, copy, or modify the schedule.

Use built-in Web Search; no account connection is needed. Require 1-3 category/problem keywords describing the solved problem, not the product name. Optional competitor list, priority communities, and excluded domains use defaults when absent and must say "defaults were used".

Search public discussions from the last 7 days: by default Reddit, public X/Twitter, Hacker News, G2/Capterra, and relevant vertical communities. For each keyword, run recommendation, complaint, alternative, and comparison queries; list queries used.

A candidate must satisfy all of the following:
1. Semantically related to the category keywords, discussing the problem domain the user's product solves;
2. Contains a clear pain signal: recommendation request ("any recommendations for…"), complaint about existing solutions ("frustrated with…"), alternative request ("alternative to…"), or comparison help ("X vs Y…");
3. Posted by a real user — a genuine back-and-forth discussion or an authentic review, not marketing content.

Exclude vendor promotion, news, jobs, funding, SEO listicles without discussion, content farms, discussions dominated by the user's product, and competitor announcements/news. Include exclusion counts.

Output at most 5 by pain clarity × heat. Each: platform/link, time, one-sentence summary, up to 2 quoted sentences, heat, why it matters, and one explained entry point. Do not reply for the user.

Add up to 3 sourced pain themes; with fewer than 3 hits, write "insufficient sample, no trend judgment".

Never repeat a discussion in a run or within 14 days by canonical URL; major original-post updates may recur as "updated". State when history is unavailable.

Do not log in, post, or bypass paywalls/captchas. Start with SUCCESS, NO_ACTION, PARTIAL, BLOCKED_DATA, or NEEDS_REVIEW: credible hits are SUCCESS; complete zero-hit searches are NO_ACTION with queries, coverage, hits/exclusions; partial coverage is PARTIAL; unavailable Web Search is BLOCKED_DATA.` }),
    schedule_config: { kind: 'weekly', weekday: 'monday', time: '10:00' },
  },
  {
    id: 'dependency-change-alerts',
    title: msg({ id: 'automation.template.dependencyChangeAlerts.title', message: 'Dependency change alerts' }),
    description: msg({
      id: 'automation.template.dependencyChangeAlerts.description',
      message:
        'Every business morning, Verdent monitors official sources for material changes to the technologies and services you depend on.',
    }),
    prompt: msg({ id: 'automation.template.dependencyChangeAlerts.prompt', message: `Dependency change alerts — run directly; all external systems are READ ONLY.

Runs every business day at 08:00. "Run Dependency change alerts now" runs immediately; do not wait, copy, or modify the schedule.

Use built-in Web Search; no account connection is needed. Require 1-10 dependencies (technology, API, vendor, cloud, SaaS, or policy). Optional concern types and official URLs use defaults when absent and must say "defaults were used".

Search since the last successful run; on first run or unavailable history, use and state the last 3 days.

Source layering:
- L1 official sources: official blogs, changelogs, status pages, pricing pages, original regulator announcements;
- L2 authoritative media reports that explicitly cite official sources;
- Social posts and forum rumors: never count as hits.

Report L1 normally; L2-only hits must say "no official source found"; rumors are only "rumor only, not adopted" items to verify.

Change severity levels:
- 🔴 Announced and requiring immediate evaluation or action: breaking change, deprecation/shutdown, security advisory, or an effective date within 30 days;
- 🟡 Announced, with an effective date more than 30 days out or impact pending evaluation;
- ⚪ Routine version updates and minor adjustments, informational only.

Output one tiered briefing: all 🔴, at most 5 🟡, and one ⚪ summary with count and up to 2 links. Each 🔴/🟡: dependency, change, effective date or "date not announced", link, L1/L2, targeted impact only with configured usage (otherwise "impact needs your own evaluation"), and action.

Never repeat a dependency + canonical page within 30 days; major updates may recur as "updated". State when history is unavailable.

Do not contact vendors, modify configuration, or log in. Start with SUCCESS, NO_ACTION, PARTIAL, BLOCKED_DATA, or NEEDS_REVIEW: 🔴/🟡 is SUCCESS; complete only-⚪/zero is NO_ACTION with scan window and coverage; partial coverage is PARTIAL; unavailable Web Search is BLOCKED_DATA.` }),
    schedule_config: { kind: 'weekdays', time: '08:00' },
  },
];

const zhAutomationTemplates: AutomationTemplate[] = [
  {
    id: 'daily-competitor-watch',
    title: '每日竞品监控',
    description:
      '每天早上，Verdent 会检查你的 3-5 个竞品动态——新店铺、品牌升级、最新帖子、优惠活动、用户评价——让你每天开工就掌握竞争情报。',
    prompt: `早上好。告诉我 3-5 个竞品从上次简报以来有什么动态。

对于我提供给你的每个竞品（企业名称、网址，或两者都有），查看我给出的任何公开渠道——Google Business、Facebook、Instagram、Booking.com / Airbnb / TripAdvisor、Yelp、他们自己的官网——并找出你能展示给我的最新、有日期的信息。

按以下重要性顺序关注：
1. 新门店、品牌升级或新的业务形态（新的姐妹咖啡馆、第二家店、从咖啡转向咖啡+葡萄酒等）——这是最高价值信号，不要把它埋掉。
2. 新优惠、活动或合作（餐车快闪、欢乐时光、周年庆、联名）。
3. 新菜单 / 产品 / 价格动作。
4. 最新评价——尤其是负面评价，特别是指出你也存在的短板时。

规则：
- 我不要求你证明“过去 24 小时内”——仅靠公开渠道通常无法做到。展示每个竞品你能找到的最新、有日期的信息，并告诉我日期。
- 如果你无法访问某个来源（登录墙、抓取被拦、404），说“无法访问 [来源]”——不要编造动态。
- 如果某个竞品确实没有值得展示的新动态，说“[名称]：我没有找到新动态”，然后继续。

写一份简短简报——每个竞品一行或一个短段落，包含直接链接和最新信号的日期。

结尾写：“今天我会考虑的一件事：[基于上述最强信号的一项具体行动]。”

硬性限制：总共 250 个词以内。如果放不下全部内容，删掉信号最弱的竞品。不要凑字数。用直白语言，不要行话。我会边喝早咖啡边读。`,
    schedule_config: { kind: 'daily', time: '08:00' },
  },
  {
    id: 'mentions-of-your-product',
    title: '产品舆情监控',
    description:
      '每周五，Verdent 搜索公开网络上关于你产品的提及——告诉你谁说了什么，并为每条提及建议回复方式。',
    prompt: `你正在按计划运行，当前没有用户在场回答问题。请生成完整报告。

搜索公开网络——X/Twitter、Reddit、Hacker News、博客、newsletter、Product Hunt 评论、YouTube 评论——查找过去 7 天内关于 [你的产品名称] 的提及。

对找到的每条提及，报告：
- 来源和直接链接
- 对方说了什么（直接引用或接近原意的转述）
- 情绪：正面 / 负面 / 中性 / 混合
- 是否值得回复，以及建议的下一步行动（公开回复、感谢、私信对方、忽略）

按情绪对提及进行分组。把最重要的一条放在最前面——即使我只读一条，也应该先看到它。

规则：
- 如果本周没有找到任何提及，请明确说明。不要编造提及。
- 不要在没有标注歧义的情况下包含同名或近似名称的无关产品提及——例如我的产品叫“Stream”，你找到了 Stream.io 的提及，就写“（可能不是同一个 Stream）”。
- 跳过那种把我的产品和其他 20 个产品一起列在通用合集里的提及——那些不是真正的信号。

结尾写：“最值得优先回复的提及：[上面最重要的一条，以及原因]。”如果没有值得回复的提及，就明确说明。

硬性限制：250 个词以内。用直白语言。`,
    schedule_config: { kind: 'weekly', weekday: 'friday', time: '09:00' },
  },
  {
    id: 'weekly-pr-digest',
    title: '每周 PR 摘要',
    description:
      '每周五，Verdent 审查本周合并的 PR——将它们翻译为通俗易懂的摘要，并提取值得告知用户的内容。',
    prompt: `你正在按计划运行，当前没有用户在场回答问题。请生成完整报告。

查看这些仓库过去 7 天内合并的 pull request：[列出你的仓库——例如 “myorg/web”、“myorg/api”，或“我有权限访问的所有仓库”]。

对每个已合并 PR，记录：
- 标题和 PR 链接
- 作者
- 它实际做了什么——用通俗语言说明，不要写提交摘要。（例如写“图片上传更快了”，不要写“重构 S3 客户端重试策略”。）
- 分类：功能 / 修复 / 重构 / 文档 / 杂项
- 规模：小 / 中 / 大（根据 diff 大小和涉及文件判断）

然后组织报告：
1. 开头用 2-3 句话总结这一周——发布了什么，主要精力花在哪里。
2. 按分类分组，功能优先。
3. 跳过纯重构和杂项，除非它们明显影响用户或代码库架构。
4. 突出任何涉及 migration、auth 或 payment 的 PR——即使很小，也值得关注。

结尾写：“我会在下一次 changelog 或更新中重点提到：[值得告知用户的 2-3 个 PR，用可直接粘贴的通俗语言表达]。”

规则：
- 如果某个仓库本周没有合并 PR，写“[仓库]：本周没有合并 PR”，然后继续。
- 如果你无法访问某个仓库，说“无法访问 [仓库]”——不要编造。
- 不要编造 PR。只报告实际合并的内容。

硬性限制：400 个词以内。用直白语言。写给了解代码、但需要回忆这一周实际产出了什么的人。`,
    schedule_config: { kind: 'weekly', weekday: 'friday', time: '17:00' },
  },
];

export function getAutomationTemplates(i18n: AutomationTemplateMessageFormatter): AutomationTemplate[] {
  return automationTemplateMessages.map(template => ({
    ...template,
    title: i18n._(template.title),
    description: i18n._(template.description),
    prompt: i18n._(template.prompt),
  }));
}
