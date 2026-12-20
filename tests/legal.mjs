// The Terms of Use, Privacy Policy and Accessibility Statement (web 1.1.0), in a
// real browser engine: 26 numbered sections (web 8.9.0; put in order in 8.9.5) as real headings, numbered
// subsections, lettered lists, the common questions with YouTube's links, a last
// updated date on each page, and the three in every page's footer. Run with the
// site served:
//   node --import ./tests/github-stub.mjs tests/legal.mjs http://localhost:8765
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

// ------------------------------------------------------------ Terms of Use
await page.goto(base + '/terms.html');
{
  const h2s = await page.locator('main h2').allTextContents();
  const numbered = h2s.filter((t) => /^\d+\. /.test(t));
  check(numbered.length === 26, `26 numbered sections, each a real heading: ${numbered.length}`);
  check(numbered.every((t, i) => t.startsWith(`${i + 1}. `)), 'numbered 1 to 26 in order');
  const titles = numbered.map((t) => t.replace(/^\d+\. /, ''));
  // (8.9.5, Russell) In order: what you may do, what you must not, the content, each service, the Windows
  // version, then the general terms, with the governing law and Contact last.
  check(titles.join(' | ') === ['Acceptance of these Terms', 'Your license to play', 'All ages', 'Assistive technology is always allowed', 'Recording and streaming',
    'Hacking and security', 'Cheating and tampering', 'Bots and automated access', 'Attacks and overload', 'Malware, phishing and impersonation',
    'Copying and redistribution', 'No selling', 'The sounds', 'Names and identity', 'AI assistance and copyright',
    'The Chat', 'The Leaderboards', 'Share buttons and outside services', 'The Windows version',
    'Enforcement', 'No warranty', 'Limitation of liability', 'Changes to these Terms', 'Severability and entire agreement', 'Governing law', 'Contact'].join(' | '), `the sections in order: ${titles.join(', ')}`);
  for (const want of ['Acceptance of these Terms', 'All ages', 'Hacking and security', 'Cheating and tampering', 'Bots and automated access', 'Attacks and overload',
    'Malware, phishing and impersonation', 'Copying and redistribution', 'No selling', 'The sounds', 'Names and identity', 'Share buttons and outside services',
    'AI assistance and copyright', 'Enforcement', 'No warranty', 'Limitation of liability', 'Changes to these Terms', 'Severability and entire agreement', 'Contact',
    'Assistive technology is always allowed', 'Recording and streaming', 'The Windows version', 'The Chat', 'The Leaderboards', 'Governing law']) {
    check(titles.includes(want), `section: ${want}`);
  }
  const h3s = await page.locator('main h3').allTextContents();
  check(h3s.some((t) => t.startsWith('5.1 ')) && h3s.some((t) => t.startsWith('5.2 ')) && h3s.some((t) => t.startsWith('5.3 ')) && h3s.some((t) => t.startsWith('17.2 ')), `numbered subsections as headings, such as 5.1 to 5.3 and 17.2: ${h3s.filter((t) => /^5\./.test(t)).join(', ')}`);
  const lettered = await page.locator('main ol[type="a"]').count();
  check(lettered >= 6, `lettered lists for things to do and not to do: ${lettered}`);
  const contents = await page.locator('nav.contents a').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)));
  const missing = [];
  for (const id of contents) if (!(await page.locator('#' + id).count())) missing.push(id);
  check(contents.length === 27 && missing.length === 0, `every contents link has its section ${missing}`);
  check(/Last updated: \d+ \w+ 2026\./.test(await page.locator('header.site p').textContent()), 'the date last updated is at the top');
  const text = await page.locator('main').textContent();
  check(/The game is free, and it stays free/.test(text) && /No one may sell, rent, license or charge money/.test(text), 'no selling is stated plainly in its own section');
  check(/Ordinary search engines may index/.test(text), 'search engines are allowed');
  check(/never treated as bots/.test(text), 'assistive technology is never a bot');
  check(/end your permission to use the site/.test(text) && !/access may be blocked/.test(text), 'enforcement promises only what can be done');
  check(/laws of the State of Ohio/.test(text), 'governing law: Ohio');
  const sectionText = async (id) => (await page.locator(`#${id} + p`).textContent()) || '';
  check(/^These Terms are governed by the laws of the State of Ohio/.test(await sectionText('s25')) && /^Questions concerning these Terms/.test(await sectionText('s26')), 'the governing law is a section of its own, and Contact is the last section');
  check(h3s.includes('6.2 Responsible security reporting') && !h3s.some((t) => /Vulnerabilities discovered/.test(t)) && /except as permitted by section 6\.2/.test(text), 'one subsection on reporting a weakness, beside the rules it relaxes');
  check(/Anyone of any age may play/.test(text), 'all ages');
  check(/report it to the Developer privately/.test(text), 'responsible security reporting');
  check(/You may earn money from your own gameplay videos/.test(text) && /exception to section 12/.test(text), 'monetized videos are allowed as an exception to no selling');
  // The common questions.
  const q = await page.locator('#questions ~ h3').allTextContents();
  check(q.length >= 6 && /record or stream/.test(q[0]), `common questions at the end: ${q.length}`);
  const recordAnswer = await page.locator('#q-record ~ p').first().textContent();
  check(/^Absolutely!/.test(recordAnswer) && /encouraged/.test(recordAnswer) && /niche/.test(recordAnswer), `the recording answer starts with Absolutely and encourages it: ${recordAnswer.slice(0, 60)}`);
  const links = await page.locator('main a[href^="https://"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  check(links.includes('https://support.google.com/youtube/answer/2797454') && links.includes('https://support.google.com/youtube/answer/12104471') && links.includes('https://www.youtube.com/howyoutubeworks/policies/community-guidelines/'), 'links to disputing, appealing and the Community Guidelines');
  check(/Escalate to Appeal/.test(text) && /seven days/.test(text) && /copyright strike/.test(text), 'Escalate to Appeal, its seven days and the strike warning are explained');
  check(/paid promotion of the game without permission/.test(text), 'paid promotion without permission is listed among the things not to do');
  // Web 1.1.2: one set of Terms for both versions.
  check(/They also cover the Windows version of Endless Labyrinth/.test(text) && !/do not cover the Windows version/.test(text), 'the Terms cover the Windows version');
  check(/downloading or playing the Windows version, you accept these Terms/.test(text), 'downloading or playing on Windows is acceptance');
  check(h3s.some((t) => t === '11.4 Improvements and fan versions') && /only with the Developer's prior written permission/.test(text), 'changing the game or sharing a version built from it needs written permission');
  check(h3s.some((t) => t === '11.5 Your own game') && /creating your own game from scratch, using your own code and your own sounds/.test(text), 'making your own game from scratch is free');
  for (const sub of ['19.1 Official download only', '19.2 No changing the program', '19.3 Save files are sealed', '19.4 Windows security warnings']) check(h3s.includes(sub), `Windows subsection: ${sub}`);
  check(/SmartScreen/.test(text) && /do not run it/.test(text), 'the Windows security warning is explained honestly');
  check(q.some((t) => /cover the Windows version/.test(t)) && q.some((t) => /change the game, or make my own version/.test(t)), 'common questions about Windows and about changing the game');
  // Web 1.4.0: a formal register, with defined terms, and the Windows update facility.
  check(/legally binding agreement/.test(text) && /trading as DevHinderman2026 \(the "Developer"\)/.test(text), 'the Terms are a legally binding agreement with a defined Developer');
  check(h3s.includes('1.3 Definitions') && /"Windows Program" means/.test(text) && /"Save Data" means/.test(text) && /"Assistive Technology" has the meaning/.test(text), 'section 1.3 defines the terms used');
  check(/personal, non-exclusive, non-transferable, revocable licence/.test(text), 'the licence is granted in the usual words');
  check(/"as is" and "as available"/.test(text) && /merchantability/.test(text), 'the warranty disclaimer is complete');
  check(h3s.includes('19.5 Updates to the program') && /only at your request/.test(text) && /contains no automatic update facility/.test(text) && /players folder, containing your Save Data, is not altered by an update/.test(text), 'section 19.5 covers Check for Updates: by request only, no automatic updates, saves untouched');
  check(q.some((t) => /How does the Windows game update/.test(t)), 'a common question explains updating');
  // Web 8.7.0: the Chat, the site's own, for ages 13 and over (8.6.0's ready-made service was withdrawn in 8.6.1).
  for (const sub of ['16.1 What the Chat is', '16.2 Ages 13 and over', '16.3 Public messages only', '16.4 Conduct', '16.5 Names and the Developer', '16.6 Moderation', '16.7 Your messages', '16.8 Availability']) check(h3s.includes(sub), `Chat subsection: ${sub}`);
  check(/The Game itself contains no chat facility/.test(text) && /open only to persons aged 13 or over/.test(text), 'the game has no chat; the Chat page is 13 and over');
  check(/only if you are 13 years of age or older/.test(text) && /permission of a parent or guardian/.test(text), 'the Chat: 13 and over, under 18 with permission');
  check(/The Chat has no private messages/.test(text) && /only with the Developer's own passphrase/.test(text) && /not monitored at all times/.test(text), 'the Chat: public only, the developer known by his passphrase, not always monitored');
  check(/from one hour to thirty days at most/.test(text) && /may pause the Chat/.test(text) && !/innit/.test(text), 'the Chat: kept one hour to thirty days, as set; it may be paused; the withdrawn service is not named');
  check(q.some((t) => /Is there a chat/.test(t)), 'a common question explains the chat');
  // Web 8.9.0: the Leaderboards (weekly Chaos board, Daily Challenge and event boards, the winner's reward).
  for (const sub of ['17.1 What the Leaderboards are', '17.2 What is sent, and the Leaderboards setting', '17.3 Names and the Developer\'s entries', '17.4 Fair play', '17.5 The weekly winner and the reward', '17.6 The ceremony', '17.7 Event and Daily Challenge boards', '17.8 Signed results and availability']) check(h3s.includes(sub), `Leaderboards subsection: ${sub}`);
  check(/sends its score, how long it lasted and a random identifier/.test(text) && /while it is off, nothing is sent/.test(text), 'the Leaderboards: what each run sends, and the setting');
  check(/four weeks after the week of a weekly board/.test(text) && /thirty days after the day of a Daily Challenge board or the end of an Event/.test(text) && /kept there permanently/.test(text), 'the Leaderboards: kept four weeks or thirty days; signed results kept for good');
  check(/script, a bot or any other automated means/.test(text) && /removed or passed over/.test(text) && /keep a browser off the Leaderboards/.test(text), 'the Leaderboards: cheating rules, removal and barring');
  check(/in every mode of the Web Game, and not in Chaos Mode alone/.test(text) && /except in the Daily Challenge/.test(text)
    && /25 percent more starting health in Tower Mode, World Survival Mode and Chaos Mode, and one extra life in Find the Voice, The Abyss, The Cursed Park, Wizard and Toy Memory/.test(text)
    && /50 percent more starting ammo in Battle Mode, Driving Mode, Island Mode, World Survival Mode and Chaos Mode/.test(text)
    && /30 extra seconds on the starting clock in Standard Mode, Battle Mode, Driving Mode, Volcanic Caves, The Edge and Chaos Mode/.test(text)
    && /A mode not named for a week's reward is unchanged that week/.test(text), 'the Leaderboards: the weekly winner\'s reward, in every mode, and exactly which modes each reward reaches (8.9.6)');
  check(/every player hears it announced once/.test(text) && /shows its best player as soon as they score/.test(text) && /may remove any entry from any board/.test(text), 'the Leaderboards: the ceremony, event boards, removal');
  check(!/from the Website, through his developer tools|published from the website/i.test(text), 'events are not said to be published from the website');
  check(q.some((t) => /leaderboards work/.test(t)), 'a common question explains the leaderboards');
}

// ------------------------------------------------------------ the other two
for (const [pg, title, must] of [
  ['privacy.html', 'Privacy Policy', [/collects no personal data/, /only when you tap one of their buttons/, /GitHub Pages/, /IP address/, /sends nothing about you during play/,
    /covers the website, the game it plays, and the Windows version/, /players folder, on your own computer/, /newer version of the game has been released/, /only if a sound in its sounds folder is missing or damaged/, /NV Access/,
    /when you choose Check for Updates and confirm the update by pressing Y/, /contains no automatic update facility/, /players folder, containing your Save Data, is not read, transmitted or altered by an update/, /trading as DevHinderman2026/,
    /6\. The Chat/, /only after you press the button that opens the Chat/, /The Chat does not store your IP address/, /from one hour to thirty days at most/, /not open to anyone under 13/, /Cloudflare's Privacy Policy/,
    /7\. The leaderboards/, /how long the run lasted/, /random identifier/, /one-way scramble of your connection's IP address/, /never made merely by visiting the Website/, /four weeks after its week ends/, /thirty days after its day/, /kept permanently/, /While it is off, the Game sends nothing to the leaderboards/, /can remove an entry/, /10\. Changes to this Policy/, /11\. Contact/]],
  ['accessibility-statement.html', 'Accessibility Statement', [/VoiceOver on an iPhone, iPad or Mac, TalkBack on Android, ChromeVox on a Chromebook, and Orca on Linux/, /turn your screen reader off while you play/, /remains available to Windows computers as a download/, /Chrome, Edge and Safari/, /high contrast and bigger text/,
    /NVDA and JAWS/, /Check for Updates/, /region named Alert/]],
]) {
  await page.goto(base + '/' + pg);
  check((await page.locator('header.site h1').textContent()) === title, `${pg}: ${title}`);
  check(/Last updated: \d+ \w+ 2026\./.test(await page.locator('header.site p').textContent()), `${pg}: the date last updated is at the top`);
  const text = await page.locator('main').textContent();
  for (const re of must) check(re.test(text), `${pg} says: ${re}`);
  check((await page.locator('main h2').count()) >= 5, `${pg}: real headings`);
}

// ------------------------------------------------------------ (8.9.5) the Privacy Policy's order, and links into both
await page.goto(base + '/privacy.html');
{
  const numbered = (await page.locator('main h2').allTextContents()).filter((t) => /^\d+\. /.test(t));
  check(numbered.join(' | ') === ['1. No collection of personal data', '2. Data stored in your browser', '3. Transmissions during play and backups', '4. GitHub, the hosting provider', '5. Share buttons',
    '6. The Chat', '7. The leaderboards', '8. The Windows version', '9. Children', '10. Changes to this Policy', '11. Contact'].join(' | '), `the Privacy Policy's sections in order, Contact last: ${numbered.join(', ')}`);
  const contents = await page.locator('nav.contents a').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)));
  check(contents.length === 11 && (await Promise.all(contents.map((id) => page.locator('#' + id).count()))).every((n) => n === 1), 'every contents link has its section');
}
for (const [pg, want] of [['chat.html', { 'terms.html#s16': 'The Chat', 'privacy.html#p6': 'The Chat' }], ['leaderboard.html', { 'terms.html#s17': 'The Leaderboards', 'privacy.html#p7': 'The leaderboards' }], ['terms.html', { 'privacy.html#p6': 'The Chat', 'privacy.html#p7': 'The leaderboards' }]]) {
  await page.goto(base + '/' + pg);
  const hrefs = await page.locator('main a[href*=".html#"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  for (const [href, title] of Object.entries(want)) {
    const p2 = await browser.newPage();
    await p2.goto(base + '/' + href);
    const h = await p2.locator('#' + href.split('#')[1]).textContent().catch(() => '');
    await p2.close();
    check(hrefs.includes(href) && h.replace(/^\d+\. /, '') === title, `${pg} links to ${href}, which is ${title}: ${h}`);
  }
}

// ------------------------------------------------------------ in every footer
for (const pg of ['index.html', 'about.html', 'events.html', 'terms.html', 'play.html']) {
  await page.goto(base + '/' + pg);
  if (pg === 'play.html') {
    check((await page.locator('footer.site').count()) === 0, 'the play page has no footer: the whole screen is the game');
    continue;
  }
  const hrefs = await page.locator('footer.site nav a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  check(hrefs.includes('terms.html') && hrefs.includes('privacy.html') && hrefs.includes('accessibility-statement.html'), `${pg}: the footer links to the three legal pages`);
  const navHrefs = await page.locator('nav.site a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  check(!navHrefs.includes('terms.html'), `${pg}: the legal pages are not in the site links`);
}
check(errors.length === 0, `no page errors ${errors}`);

await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
