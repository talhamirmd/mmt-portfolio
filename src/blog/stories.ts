/**
 * The blog. Each entry becomes a page at /blogs/<slug>, and the list, the
 * "Next story" links and the search-engine data update by themselves.
 *
 * To add a story, add an entry and write the body as blocks. Pictures go in
 * public/blogs/.
 */

export type Block =
  | { type: 'p'; text: string }
  | { type: 'h'; text: string }
  | { type: 'ul' | 'ol'; items: string[] }
  | { type: 'code'; text: string }
  | { type: 'img'; src: string; alt: string; caption?: string; width: number; height: number }
  | { type: 'link'; href: string; text: string }
  /** A row of boxes. `next` is the word on the arrow to the following box. */
  | { type: 'flow'; steps: { role: string; host: string; detail: string; next?: string }[] }
  /** Rows that open and close. */
  | { type: 'cases'; items: { title: string; did: string; caught: string }[] };

export interface Story {
  slug: string;
  title: string;
  tag: string;
  readTime: string;
  summary: string;
  body: Block[];
}

export const stories: Story[] = [
  {
    slug: 'soc-lab',
    title: 'Building my own SOC lab',
    tag: 'Case study',
    readTime: '5 min read',
    summary: 'Kali on one side, a Windows machine on the other, Wazuh in the middle. I attacked myself and tried to catch it.',
    body: [
      { type: 'p', text: 'I wanted to see what an analyst actually sees when something goes wrong on a machine, instead of just reading about it. So I set up a small lab at home: a Kali box to attack from, a Windows machine to attack, and Wazuh in the middle watching everything.' },
      { type: 'p', text: 'Then I broke things on purpose and tried to catch myself.' },
      { type: 'h', text: 'The setup' },
      {
        type: 'flow',
        steps: [
          { role: 'Attacker', host: 'Kali Linux', detail: 'Where I attacked from', next: 'attacks' },
          { role: 'Target', host: 'Windows machine', detail: 'Running Sysmon and the Wazuh agent', next: 'logs' },
          { role: 'SIEM', host: 'Wazuh', detail: 'Collecting logs and raising alerts', next: 'alerts' },
          { role: 'Analyst', host: 'Me', detail: 'Working out what actually happened' },
        ],
      },
      { type: 'p', text: 'I also ran Nmap and Nessus against the same Windows machine to find its weak spots, then fixed them one by one.' },
      { type: 'h', text: 'What I tried' },
      {
        type: 'cases',
        items: [
          {
            title: 'Brute-force login',
            did: 'Threw a long list of wrong passwords at a local account from Kali.',
            caught: "Windows logged every failure as a 4625, and Wazuh rolled them up into one bigger alert. The failures weren't the interesting part, though. What I really wanted to know was whether a 4624 (a successful login) showed up right after them.",
          },
          {
            title: 'Sketchy PowerShell',
            did: 'Ran a few encoded, hidden-window PowerShell commands on the Windows machine, the kind of thing malware likes to do.',
            caught: 'Sysmon saved the full command line, so I could decode the base64 and read exactly what ran. Then I checked whether that process tried to talk to anything on the network.',
          },
          {
            title: 'Malware test',
            did: "Dropped the EICAR test file. Every antivirus flags it, but it's completely harmless.",
            caught: "Defender caught it and Wazuh's file monitoring flagged the new file. I checked the hash, made sure it got quarantined, and wrote it up like a real ticket.",
          },
        ],
      },
      { type: 'h', text: 'What I took away' },
      {
        type: 'ul',
        items: [
          "The failed logins aren't the scary part. The one successful login after them is.",
          'Out of the box, Wazuh is loud. I spent more time deciding what deserves an alert than setting anything up.',
          "Writing each one up like a real ticket felt like overkill at first. Looking back, it's the habit I'd recommend most.",
        ],
      },
      { type: 'link', href: 'https://github.com/talhamirmd/SOC-Lab-Test', text: 'See the lab on GitHub' },
    ],
  },
  {
    slug: 'is-this-website-secure',
    title: 'How to check if a website is secure',
    tag: 'Quick Learning',
    readTime: '3 min read',
    summary: 'What HTTP and HTTPS actually mean, and the three clicks I use to check any site.',
    body: [
      { type: 'p', text: 'People ask me this a lot, usually right before they type a card number somewhere. The good news is your browser already does most of the checking. You just need to know where to look.' },
      { type: 'h', text: 'First, HTTP vs HTTPS' },
      { type: 'p', text: 'HTTP is how your browser and a website talk to each other. The problem with plain HTTP is that everything goes across in readable text. Anyone sitting on the same network, like on public Wi-Fi at a café, can see what you send, including passwords.' },
      { type: 'p', text: 'HTTPS is the same thing with an S for secure. It wraps the conversation in encryption (TLS), so anyone in the middle just sees scrambled data. It also proves the site is who it says it is, using a certificate that a trusted authority has signed.' },
      {
        type: 'ul',
        items: [
          "HTTP: readable by anyone in between, and no proof of who you're talking to.",
          'HTTPS: encrypted, and the site has shown a valid certificate.',
        ],
      },
      { type: 'h', text: 'How to check, step by step' },
      { type: 'p', text: "I'll use my own portfolio as the example. In Chrome, start with the small icon on the left of the address bar. It used to be a padlock and now looks like two little sliders." },
      { type: 'img', src: 'blogs/https-address-bar.png', alt: 'Chrome address bar showing the site information icon next to talhamirmd.github.io', caption: 'Step 1: the icon to the left of the web address.', width: 432, height: 169 },
      { type: 'p', text: 'Click it. If the site uses HTTPS properly, the first line says "Connection is secure".' },
      { type: 'img', src: 'blogs/https-site-info.png', alt: 'Chrome site information panel saying Connection is secure', caption: 'Step 2: "Connection is secure" is what you want to see.', width: 672, height: 439 },
      { type: 'p', text: 'Click "Connection is secure" to go one level deeper. You should see "Certificate is valid". Click that too if you\'re curious. It shows who the certificate was issued to, who issued it, and when it expires.' },
      { type: 'img', src: 'blogs/https-certificate.png', alt: 'Chrome security panel showing Connection is secure and Certificate is valid', caption: 'Step 3: a valid certificate means the site proved its identity.', width: 679, height: 487 },
      { type: 'h', text: 'Red flags' },
      {
        type: 'ul',
        items: [
          '"Not secure" next to the address. The site is on plain HTTP, so don\'t type anything private into it.',
          'A full-page warning like "Your connection is not private". The certificate is broken, expired or fake. Go back, don\'t click through.',
          "A web address that's almost right, like paypa1.com or amaz0n-support.net. Check the spelling every time.",
        ],
      },
      { type: 'h', text: 'The catch' },
      { type: 'p', text: 'HTTPS means the connection is private. It doesn\'t mean the site is honest. Scam sites get free certificates too, so a scam can still show "Connection is secure". Use HTTPS as the minimum, then still check the web address and trust your gut.' },
    ],
  },
  {
    slug: 'ctf-explained',
    title: 'CTF explained',
    tag: 'Quick Learning',
    readTime: '4 min read',
    summary: 'What a Capture The Flag actually is, the different kinds, and a small one I built so you can try it.',
    body: [
      { type: 'p', text: 'The first time someone told me they were "doing a CTF", I assumed it was some kind of exam. It isn\'t. It\'s closer to a puzzle hunt for people who like taking things apart.' },
      { type: 'h', text: 'So what is it?' },
      { type: 'p', text: 'CTF stands for Capture The Flag. Somewhere inside a challenge, the organisers have hidden a short piece of text called a flag, usually something like flag{s0me_t3xt}. Your job is to find it and submit it. Get it right and you score points.' },
      { type: 'p', text: "The flag might be buried in a web page's source code, hidden inside an image, locked behind a weak password, or tucked away in a program you have to pull apart. Finding it means using the same skills you'd use in real security work, just somewhere it's legal and nobody gets hurt." },
      { type: 'h', text: 'The two main styles' },
      {
        type: 'ul',
        items: [
          'Jeopardy. A board of challenges split into categories, each worth points. You solve them in any order. This is the most common style and the best place to start.',
          "Attack-defence. Every team gets the same set of vulnerable services. You patch your own while attacking everyone else's. Fast, chaotic, and usually for more experienced teams.",
        ],
      },
      { type: 'h', text: 'What the challenges look like' },
      {
        type: 'ul',
        items: [
          'Web: finding holes in websites, like hidden pages, bad logins or SQL injection.',
          'Crypto: breaking or decoding something that was encrypted badly.',
          "Forensics: digging through files, disk images or network captures to find what's hidden.",
          'Reverse engineering: taking a program apart to see what it really does.',
          "Pwn: abusing a bug in a program to make it do something it shouldn't.",
          'OSINT: tracking something down using only public information.',
        ],
      },
      { type: 'h', text: 'Why bother?' },
      { type: 'p', text: 'Because reading about SQL injection and actually pulling data out with it are very different things. Getting stuck on a challenge and working your way out sticks in your head far longer than any article does.' },
      { type: 'h', text: 'Try mine' },
      { type: 'p', text: 'I built a small one so you can see how it works without signing up for a big competition. It has four missions, each split into three phases. Solve a phase, submit the flag, and the next one unlocks. Every phase has three hints if you get stuck, and your progress saves to your account.' },
      { type: 'p', text: "You don't need anything special: your browser's dev tools (press F12), CyberChef for decoding things, and Python if you feel like scripting something. It runs on a free server, so give it a few seconds to wake up the first time." },
      { type: 'link', href: 'https://mmt-ctf.onrender.com', text: 'Play MMT_CTF' },
      { type: 'p', text: 'If you get hooked, picoCTF is a great free place to keep going as a beginner, and CTFtime.org lists competitions happening around the world.' },
    ],
  },
  {
    slug: 'brute-force-triage',
    title: 'What I check when a brute-force alert fires',
    tag: 'SOC',
    readTime: '4 min read',
    summary: 'My checklist for a pile of failed logins, and the one thing that actually matters.',
    body: [
      { type: 'p', text: 'The first time I triggered a brute-force alert in my lab, I stared at a few hundred failed logins and had no idea where to start. This is the order I work in now.' },
      {
        type: 'ol',
        items: [
          'Figure out the scope. Which account, which machine, which IP, and over how long? One account getting hammered from one IP is a different problem to lots of accounts from one IP. That second one is password spraying.',
          "Look for a success. Search the same IP and account for a 4624 after all the 4625s. If there's a success at the end, that's the one I escalate.",
          'Check the logon type. Type 3 is over the network and type 10 is RDP, so both point to someone remote. Type 2 means someone sitting at the keyboard.',
          "Read the failure code. 0xC000006A means the account is real and the password was wrong. 0xC0000064 means the username doesn't exist, which usually means someone is guessing usernames.",
          "Lock it down and write it up. If I'm not sure, I reset the password and block the IP, then note down what I checked and what I ruled out.",
        ],
      },
      { type: 'p', text: "Honestly, most of these turn out to be someone whose phone still has their old password saved. The checklist is for the one time it isn't." },
    ],
  },
  {
    slug: 'nmap-vs-nessus',
    title: "Nmap and Nessus aren't the same thing",
    tag: 'VAPT',
    readTime: '3 min read',
    summary: "I used to treat them as interchangeable. They're not, and here's how I use them together.",
    body: [
      { type: 'p', text: "The short version: Nmap tells you what's there, Nessus tells you what's wrong with it. I used to run one or the other and call it done. I don't anymore." },
      { type: 'h', text: 'Nmap first' },
      { type: 'code', text: 'nmap -sV -sC -p- 192.168.56.0/24' },
      { type: 'p', text: "All ports, service versions, default scripts. What I get back is basically an inventory: which machines are up, which ports are open, and what's listening on them. It's also how I spot things that shouldn't be there at all, like RDP open on a machine that has no reason to have it." },
      { type: 'h', text: 'Then Nessus' },
      { type: 'p', text: 'Nessus takes that list and checks it against known problems: missing patches, weak TLS, default passwords. If you give it credentials it can log in and look at installed software too, which finds a lot more.' },
      { type: 'h', text: 'How I put them together' },
      {
        type: 'ul',
        items: [
          "Nmap to confirm what's actually in scope, and to catch machines nobody told me about.",
          'Nessus on those machines, with credentials if I can get them.',
          'Check the high and critical findings by hand before reporting them. Scanners get things wrong.',
          "Once something's fixed, scan again to make sure it really is.",
        ],
      },
    ],
  },
  {
    slug: 'encoded-powershell',
    title: 'Catching sketchy PowerShell with Sysmon',
    tag: 'Endpoint',
    readTime: '3 min read',
    summary: "Why Sysmon is the first thing I'd install on any Windows machine I care about.",
    body: [
      { type: 'p', text: "Attackers love PowerShell because it's already on every Windows machine. Normal Windows logs will tell you PowerShell ran. Sysmon tells you what it ran, what started it, and what it did after." },
      { type: 'h', text: 'Things that make me look twice' },
      {
        type: 'ul',
        items: [
          "-EncodedCommand (or -enc). The command is base64, so you can't read it at a glance.",
          "-WindowStyle Hidden together with -NoProfile. It doesn't want you to see it.",
          'A weird parent. PowerShell started by Word or Excel is almost never a good sign.',
          "IEX with Net.WebClient or Invoke-WebRequest. That's something being downloaded and run straight away.",
        ],
      },
      { type: 'h', text: 'What I do next' },
      { type: 'p', text: 'Sysmon event 1 gives me the full command line, so I can decode the base64 and read it. Event 3 shows if it connected to anything, and event 11 shows if it dropped any files. Between those three I can usually decide whether the machine needs to come off the network.' },
      { type: 'code', text: "[Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('<payload>'))" },
    ],
  },
];
