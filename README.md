# MMT Portfolio

My personal portfolio. I'm Mir Mohammed Talha, and I work in IT support and security in Riyadh.

The site is one continuous 3D journey through space: a galaxy, Earth, a face scan, a satellite, a planet and a black hole. Every object is written live with real Linux and security commands.

**Live site:** https://talhamirmd.github.io/mmt-portfolio/

There are six easter eggs in it. Two of them give you a flag for [my CTF](https://mmt-ctf.onrender.com/), which the menu links to as well.

## Run it

You need [Node.js](https://nodejs.org/) 22.12 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173/mmt-portfolio/. The page updates while you edit.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the site on your computer |
| `npm run build` | Checks the code and writes the finished site to `dist/` |
| `npm run preview` | Shows the finished site at http://localhost:4173/mmt-portfolio/ |

## Edit the content

Almost everything is in [`src/content.ts`](src/content.ts): every word, link, date and flag. The page, the terminal, the menu and the search engine data all read from it.

| To change | Do this |
|---|---|
| Resume | Replace `public/cv.pdf` and keep the file name |
| "Open to cybersecurity roles" | Set `showOpenToWork` to `false` to hide it |
| The two lights on the globe | Change `from` and `to` in `earth`: name, the line below it, latitude and longitude. `route` is the same as a sentence for screen readers |
| Years at college | Fill in `education.years`, for example `'2020 to 2024'` |
| A certificate without a link | Add `url: 'https://...'` to its line |
| Jobs, skills, certificates | Add or remove entries in their lists |
| Projects | Change the four entries. The flight has a stop for each of them, so there have to be exactly four. `kind` is the short line on the page that shows all of them |
| Contact form | See below |
| CTF flags | Change them in `eggs`, and on the CTF site too |
| Commands that the objects are written with | Add or remove lines in `commands` |
| Picture for shared links | Replace `public/social-preview.jpg` (1200 x 630) |

### Contact form

Visitors can leave an email address or a WhatsApp number, and I get an email about it. A site at GitHub Pages can not send email, so a small script in one of my Google accounts does it: [`google/contact-form.gs`](google/contact-form.gs). To set it up:

1. Sign in at [script.google.com](https://script.google.com/) with a Google account that is **not** the one that gets the emails. Emails from an account to itself can miss the inbox, and then nothing tells me about them.
2. Create a new project, replace everything in the editor with `google/contact-form.gs`, and save. `TO` at the top is the address that gets the emails.
3. Choose **Deploy > New deployment > Web app** with **Execute as: Me** and **Who has access: Anyone**, and allow the script to send email. It needs no other permission.
4. Copy the address of the web app. It looks like `https://script.google.com/macros/s/.../exec`. Put it into `contactForm.endpoint` in `src/content.ts`. The build adds it to the security policy by itself.
5. Send yourself a test from the contact page.

To change the script later, paste it again and choose **Deploy > Manage deployments > Edit** with a new version. The address then stays the same.

The script sends at most 40 emails a day (`PER_DAY`). While `endpoint` is empty, the form can not send anything. It says so and shows my email address, so connect it before the site goes live.

### Blog

The stories are in [`src/blog/stories.ts`](src/blog/stories.ts). Add an entry and it gets its own page at `/blogs/<slug>`, a place in the list and a "Next story" link. Pictures go in `public/blogs/`.

## Publish it

A push to `main` builds the site and publishes it to GitHub Pages through [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). In the repository settings, Pages has to be set to "GitHub Actions".

## How it works

- **Particles.** Each object is about 100,000 points on a surface (30,000 on phones). A web worker calculates them while the terminal intro plays.
- **Morphing.** The graphics chip moves the points from one object to the next.
- **Commands.** The whole window is a page of command lines in thin letters, almost too dark to see. The points are drawn as a soft picture of light behind it, and the text lights up where they are.
- **Scrolling.** The scroll bar only sets the goal. The scene follows it like a weight on a soft spring, so it never jumps, and it finishes a flight by itself. One swipe or one turn of the wheel moves on by one section: once it has started a flight, the rest of it does not count. Every place on the way looks the same forwards and backwards.
- **Speed.** When a device is too slow, the page times its own drawing and then uses fewer points and a lower resolution.
- **Without 3D.** All text is normal HTML. The page works without JavaScript, without WebGL, with a keyboard, and with reduced motion.

```
index.html            page frame
src/content.ts        all words, links and flags
src/html/             turns the content into HTML when the site is built
src/blog/             blog stories and their pages
src/styles/           base.css (shared), main.css (portfolio), blog.css
src/engine/           3D: particles, shaders, shapes, shooting stars
src/journey/          scroll position, camera path, what shows when
src/ui/               terminal, intro, menu, labels, project cards, contact form, easter eggs
public/               resume, icons, pictures
```

## Security

- No trackers and no cookies. The only request to another site is the contact form, when somebody sends it
- A strict Content Security Policy in every page
- Terminal input is only ever added as plain text
- Every dependency is pinned to an exact version. `npm audit` checks them

## Credits

Built with [Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/), [three.js](https://threejs.org/), [GSAP](https://gsap.com/) and [Lenis](https://lenis.darkroom.engineering/). Fonts, map and face mesh are listed with their licences in [`public/third-party-notices.txt`](public/third-party-notices.txt).

## Contact

- Email: talhamirmohd@gmail.com
- LinkedIn: [linkedin.com/in/mirmohdtalha](https://www.linkedin.com/in/mirmohdtalha)
- GitHub: [github.com/talhamirmd](https://github.com/talhamirmd)
