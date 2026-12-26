import * as c from '../content.ts';
import { metaTags } from './head.ts';
import { esc, external, lines, prompt, windowBar, withoutScheme } from './helpers.ts';

/** Scene numbers. They match the lists in src/journey/journey.ts and layout.ts. */
const STOP = { home: 0, earth: 1, about: 2, education: 3, experience: 4, skills: 5, allProjects: 6, project: 7, certificates: 11, contact: 12 };

const header = (): string => `
<header class="top">
  <a class="brand" href="#home">${esc(c.site.user)}</a>
  <nav class="menu" id="menu" aria-label="Main">
    <ul>
      ${c.navigation.map((n) => `<li><a href="#${n.id}" data-nav="${n.id}">${esc(n.label)}</a></li>`).join('\n      ')}
      <li>${external(c.menuLink.url, `${esc(c.menuLink.label)}&nbsp;<span aria-hidden="true">↗</span>`)}</li>
    </ul>
  </nav>
  <a class="btn btn-nav" href="${esc(c.site.resume)}" target="_blank" rel="noopener noreferrer">Resume</a>
  <button class="btn btn-nav menu-button" type="button" aria-expanded="false" aria-controls="menu">Menu</button>
</header>`;

const home = (): string => `
<section class="stop" id="home" data-stop="${STOP.home}" aria-labelledby="home-title">
  <div class="col">
    <h1 class="name" id="home-title" data-scramble>${lines(c.person.headingLines)}</h1>
    <p class="lead">${esc(c.galaxy.text)}</p>
  </div>
</section>`;

const earth = (): string => `
<section class="stop" id="earth" data-stop="${STOP.earth}" aria-labelledby="earth-title">
  <div class="col">
    ${prompt(c.earth.command)}
    <h2 id="earth-title" data-scramble>${lines(c.earth.heading)}</h2>
    <p class="narrow">${esc(c.earth.text)}</p>
    <p class="sr-only">${esc(c.earth.route)}</p>
  </div>
</section>`;

const about = (): string => `
<section class="stop" id="about" data-stop="${STOP.about}" aria-labelledby="about-title">
  <div class="col">
    ${prompt(c.about.command)}
    <h2 id="about-title" data-scramble>${lines(c.about.heading)}</h2>
    ${c.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('\n    ')}
  </div>
</section>`;

const education = (): string => `
<section class="stop" id="education" data-stop="${STOP.education}" aria-labelledby="education-title">
  <div class="col">
    ${prompt(c.education.command)}
    <h2 id="education-title" data-scramble>${lines(c.education.heading)}</h2>
    <p class="lead strong">${esc(c.education.school)}</p>
    <p class="tight">${esc(c.education.place)}</p>${c.education.years ? `\n    <p class="tight when">${esc(c.education.years)}</p>` : ''}
  </div>
</section>`;

const experience = (): string => `
<section class="stop" id="experience" data-stop="${STOP.experience}" aria-labelledby="experience-title">
  <div class="col col-wide">
    ${prompt(c.experience.command)}
    <h2 id="experience-title" data-scramble>${lines(c.experience.heading)}</h2>
    <ol class="jobs">
      ${c.experience.jobs
        .map(
          (j) => `<li class="job">
        <span class="when">${esc(j.dates)}</span>
        <div><h3>${esc(j.role)}</h3><p>${esc(j.company)}</p></div>
      </li>`,
        )
        .join('\n      ')}
    </ol>
  </div>
</section>`;

const skills = (): string => `
<section class="stop stop-right" id="skills" data-stop="${STOP.skills}" aria-labelledby="skills-title">
  <h2 class="sr-only" id="skills-title">Skills</h2>
  <div class="win term" id="term">
    ${windowBar(`${c.site.user}: ~/skills`)}
    <div class="term-body" id="term-body">
      <div class="term-out" id="term-out">
        <p class="term-line"><span class="g">$</span> ${esc(c.skills.command)}</p>
        <dl class="groups">
          ${c.skills.groups.map((g) => `<div><dt>${esc(g.name)}</dt><dd>${esc(g.items)}</dd></div>`).join('\n          ')}
        </dl>
      </div>
      <form class="term-form js-only" id="term-form" autocomplete="off">
        <label for="term-input"><span class="g" aria-hidden="true">$</span><span class="sr-only">Terminal command</span></label>
        <input id="term-input" type="text" placeholder="type help" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" maxlength="120">
      </form>
    </div>
  </div>
</section>`;

/** First all projects on one page, then each of them on its own. */
const projects = (): string => `
<section class="projects" id="projects" aria-label="Projects">
  <div class="stop" id="all-projects" data-stop="${STOP.allProjects}">
    <div class="col map">
      <div class="map-title">
        ${prompt(c.allProjects.command)}
        <h2 data-scramble>${lines(c.allProjects.heading)}</h2>
      </div>
      <ul class="cards">
        ${c.projects
          .map((p) => `<li><a class="card" href="#${p.id}"><b>${esc(p.heading.join(' '))}</b> <span>${esc(p.kind)}</span></a></li>`)
          .join('\n        ')}
      </ul>
    </div>
  </div>
  ${c.projects
    .map(
      (p, i) => `<article class="stop" id="${p.id}" data-stop="${STOP.project + i}" aria-labelledby="${p.id}-title">
    <div class="col">
      ${prompt(`open ~/projects/${p.folder}`)}
      <h3 class="project-title" id="${p.id}-title" data-scramble>${lines(p.heading)}</h3>
      <p class="lead">${esc(p.text)}</p>
      <p class="project-link">${external(p.url, `${esc(withoutScheme(p.url))}&nbsp;<span aria-hidden="true">↗</span>`, 'g')}</p>
    </div>
  </article>`,
    )
    .join('\n  ')}
</section>`;

const certificates = (): string => `
<section class="stop" id="certificates" data-stop="${STOP.certificates}" aria-labelledby="certificates-title">
  <div class="col">
    ${prompt(c.certificates.command)}
    <h2 id="certificates-title" data-scramble>${lines(c.certificates.heading)}</h2>
    <ul class="certs">
      ${c.certificates.list
        .map(
          (x) =>
            `<li class="cert"><span>${
              x.url ? external(x.url, `${esc(x.name)}&nbsp;<span class="g" aria-hidden="true">↗</span>`) : esc(x.name)
            }</span><span class="issuer">${esc(x.issuer)}</span></li>`,
        )
        .join('\n      ')}
    </ul>
    <p class="all-badges">${external(c.person.credly, `${esc(c.certificates.allLabel)}&nbsp;<span aria-hidden="true">↗</span>`, 'g')}</p>
  </div>
</section>`;

const contact = (): string => `
<section class="stop" id="contact" data-stop="${STOP.contact}" aria-labelledby="contact-title">
  <div class="col col-contact">
    ${prompt(c.contact.command)}
    <h2 class="contact-title" id="contact-title" data-scramble>${lines(c.contact.heading)}</h2>
    <form class="reach js-only" id="reach" novalidate>
      <p class="lead strong">${esc(c.contactForm.question)}</p>
      <label for="reach-input">${esc(c.contactForm.text)}</label>
      <div class="reach-row">
        <input id="reach-input" type="text" inputmode="email" autocomplete="email" placeholder="${esc(c.contactForm.placeholder)}" aria-describedby="reach-note" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" maxlength="254" required>
        <input name="_gotcha" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" hidden>
        <button class="btn btn-main" type="submit">${esc(c.contactForm.send)}</button>
      </div>
      <p class="reach-note" id="reach-note" role="status">${esc(c.contactForm.hint)}</p>
    </form>
    <div class="contact-foot">
      <address>
        <a href="mailto:${esc(c.person.email)}">${esc(c.person.email)}</a>
        ${external(c.person.linkedin, esc(c.person.linkedinLabel))}
        ${external(c.person.github, esc(c.person.githubLabel))}
      </address>
      <a class="btn" href="#home" id="back-to-earth">${esc(c.contact.back)} <span aria-hidden="true">↑</span></a>
    </div>
  </div>
</section>`;

const closing = (): string => `
<footer class="closing" id="closing">
  <div class="col">
    <p class="name" data-scramble>${lines(c.person.headingLines)}</p>
    ${c.showOpenToWork ? `<p class="lead strong">${esc(c.closing.openToWork)}</p>` : ''}
    <p class="closing-url g">${esc(c.site.shortUrl)}</p>
  </div>
</footer>`;

const RAIL: [string, string][] = [
  ['home', 'Start'],
  ['earth', 'Riyadh'],
  ['about', 'About'],
  ['education', 'Education'],
  ['experience', 'Experience'],
  ['skills', 'Skills'],
  ['projects', 'Projects'],
  ['certificates', 'Certificates'],
  ['contact', 'Contact'],
];

const rail = (): string => `
<nav class="rail" id="rail" aria-label="Progress">
  <div class="rail-line" aria-hidden="true"><i id="rail-fill"></i></div>
  <ol>${RAIL.map(([id, label]) => `<li><a href="#${id}" data-rail="${id}"><span class="sr-only">${label}</span></a></li>`).join('')}</ol>
  <i class="rail-ring" id="rail-ring" aria-hidden="true"></i>
</nav>`;

/** The terminal intro. It only appears when the 3D version runs. */
const introWindow = (): string => `
<div class="intro" id="intro">
  <div class="win intro-win" aria-hidden="true">
    ${windowBar(`${c.site.user}: ~`)}
    <div class="intro-body">
      <p><span class="g">$</span> <span id="intro-typed"></span><i class="cur" id="intro-cursor"></i></p>
      <ol id="intro-steps">${c.intro.steps.map((s) => `<li class="d"><span>[ <b>..</b> ]</span> <span>${esc(s)}</span></li>`).join('')}</ol>
      <div class="intro-progress" id="intro-progress"><div class="intro-track"><i id="intro-fill" data-solid></i></div><b id="intro-percent">0%</b></div>
      <p class="intro-welcome" id="intro-welcome"></p>
    </div>
  </div>
  <button class="btn intro-skip" id="intro-skip" type="button">${esc(c.intro.skip)}</button>
</div>`;

export const renderBody = (): string => `<a class="skip" href="#content">Skip to content</a>
<canvas id="scene" aria-hidden="true"></canvas>
<div class="marks" id="marks" aria-hidden="true"></div>${header()}
<main id="content" tabindex="-1">${home()}${earth()}${about()}${education()}${experience()}${skills()}${projects()}${certificates()}${contact()}
</main>${closing()}${rail()}${introWindow()}`;

/** Search engines read this to connect the page with the person. */
const structuredData = (): string =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: c.person.name,
    url: c.site.url,
    image: `${c.site.url}social-preview.jpg`,
    email: `mailto:${c.person.email}`,
    jobTitle: c.person.jobTitle,
    worksFor: { '@type': 'Organization', name: c.person.employer },
    address: { '@type': 'PostalAddress', addressLocality: 'Riyadh', addressCountry: 'SA' },
    alumniOf: { '@type': 'CollegeOrUniversity', name: c.education.school },
    knowsAbout: c.skills.groups.flatMap((g) => g.items.split(', ')),
    sameAs: [c.person.linkedin, c.person.github, c.person.credly],
  }).replace(/</g, '\\u003c');

/** The easter egg for people who read the source. The build must keep these comments. */
export const sourceComments = (): string =>
  [c.eggs.source.greeting, c.eggs.source.flag, c.eggs.source.where].map((line) => `<!-- ${line} -->`).join('\n');

export const renderHead = (): string => {
  const { title, description, url } = c.site;
  return `${metaTags({ title, description, url, type: 'profile' })}
<script type="application/ld+json">${structuredData()}</script>`;
};
