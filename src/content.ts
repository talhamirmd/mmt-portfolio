/**
 * Every word, link and flag of the portfolio lives in this file. The page, the
 * terminal, the menus and the search-engine data all read from it.
 * The blog has its own file: src/blog/stories.ts
 */

export interface Job {
  dates: string;
  role: string;
  company: string;
}

export interface SkillGroup {
  name: string;
  items: string;
}

export interface Project {
  /** Used in the web address (#soc-lab) and in the `$ open ~/projects/...` line. */
  id: string;
  folder: string;
  /** One entry per line of the big heading. */
  heading: string[];
  /** A few words for the page with all projects. */
  kind: string;
  text: string;
  url: string;
}

export interface Certificate {
  name: string;
  issuer: string;
  /** Leave out until there is a page to link to. The row then shows as plain text. */
  url?: string;
}

export const site = {
  url: 'https://talhamirmd.github.io/mmt-portfolio/',
  shortUrl: 'talhamirmd.github.io/mmt-portfolio',
  title: 'Mir Mohammed Talha | IT support and cybersecurity, Riyadh',
  description:
    'Portfolio of Mir Mohammed Talha, an IT support specialist building a security career in Riyadh. Experience, skills, projects, certificates and resume.',
  imageAlt: 'A 3D Earth written in Linux and security commands, with Bengaluru and Riyadh marked in green.',
  user: 'mir_talha@riyadh',
  resume: 'cv.pdf',
} as const;

export const person = {
  name: 'Mir Mohammed Talha',
  headingLines: ['Mir Mohammed', 'Talha'],
  jobTitle: 'IT Support Specialist',
  employer: 'DesignTech Engineering Consultants',
  email: 'talhamirmohd@gmail.com',
  linkedin: 'https://www.linkedin.com/in/mirmohdtalha',
  linkedinLabel: 'linkedin.com/in/mirmohdtalha',
  github: 'https://github.com/talhamirmd',
  githubLabel: 'github.com/talhamirmd',
  credly: 'https://www.credly.com/users/mir-mohammed-talha/badges',
} as const;

/** My own CTF. The menu and the project page link to it. */
const CTF = 'https://mmt-ctf.onrender.com/';

/** The closing screen says "Open to cybersecurity roles" while this is true. */
export const showOpenToWork = true;

export const intro = {
  command: './launch-portfolio.sh',
  steps: [
    'loading star map',
    'building 3D objects',
    'fetching projects from github.com/talhamirmd',
    'opening secure channel',
  ],
  welcome: 'WELCOME TO MY PORTFOLIO',
  skip: 'Skip intro',
} as const;

export const galaxy = {
  text: 'I find how systems break, then help stop it happening.',
} as const;

export const earth = {
  command: 'whoami --location',
  heading: ['Riyadh,', 'Saudi Arabia'],
  text: 'Where I work in IT support and build my security career.',
  /** The two lights on the globe. */
  from: { city: 'BENGALURU', note: 'FROM HERE', lat: 12.97, lon: 77.6 },
  to: { city: 'RIYADH', note: 'TO HERE', lat: 24.7, lon: 46.7 },
  /** The same for visitors who can not see the globe. Screen readers say it after the text. */
  route: 'From Bengaluru, India, to Riyadh.',
} as const;

export const about = {
  command: 'cat about.txt',
  heading: ['I like knowing', 'how things break.'],
  paragraphs: [
    'I started out building web apps, then moved into security through a penetration testing internship, a home SOC lab and my current IT role.',
    'I enjoy the investigation most: following the logs until the problem makes sense.',
  ],
  scanning: 'SCANNING',
  unlocked: 'UNLOCKED',
} as const;

export const education = {
  command: 'cat education.txt',
  heading: ['Bachelor’s in', 'Computer Science', 'Engineering'],
  school: 'HKBK College of Engineering',
  place: 'Bengaluru, India',
  /** Optional, for example '2020 to 2024'. Nothing shows while it is empty. */
  years: '',
};

export const experience: { command: string; heading: string[]; jobs: Job[] } = {
  command: 'git log --career',
  heading: ['From writing code', 'to defending it.'],
  jobs: [
    { dates: 'Jun 2026 to now', role: 'IT Support Specialist', company: 'DesignTech Engineering Consultants, Riyadh' },
    { dates: 'Apr to May 2026', role: 'Associate Software Engineer', company: 'Hodos 360 LLC' },
    { dates: 'Apr to Jun 2025', role: 'Cyber Security Intern', company: 'CDAC Bangalore' },
    { dates: 'Sep 2024 to Feb 2025', role: 'Data Quality Analyst Intern', company: 'Rooman Technologies' },
    { dates: 'Oct 2023 to Apr 2024', role: 'Web Developer', company: 'Colt Assist-Ultinity Technologies' },
  ],
};

export const skills: { command: string; groups: SkillGroup[] } = {
  command: 'skills --all',
  groups: [
    { name: 'soc', items: 'SIEM, Wazuh, incident response' },
    { name: 'offensive', items: 'Nmap, Burp Suite, ZAP, SQLMap' },
    { name: 'network', items: 'Wireshark, VPN, firewalls, IDS/IPS' },
    { name: 'systems', items: 'Windows, Linux, Active Directory' },
    { name: 'code', items: 'Python, Java, Django, SQL' },
  ],
};

/** The page with all projects. It comes before the pages of the single ones. */
export const allProjects = {
  command: 'ls ~/projects',
  heading: ['Things I’ve built.'],
} as const;

/**
 * The flight has one stop for each project, so there are always four.
 * GitHub spells two of the repositories "Recomendation". The links must keep that spelling.
 */
export const projects: [Project, Project, Project, Project] = [
  {
    id: 'soc-lab',
    folder: 'soc-lab',
    heading: ['SOC lab'],
    kind: 'Security monitoring lab',
    text: 'I attack my own machine and catch it with Wazuh, to practise detection and response.',
    url: 'https://github.com/talhamirmd/SOC-Lab-Test',
  },
  {
    id: 'capture-the-flag',
    folder: 'ctf',
    heading: ['Capture the flag'],
    kind: 'Security challenges',
    text: 'Security challenges I built and host myself, open for anyone to play.',
    url: CTF,
  },
  {
    id: 'fashion-recommender',
    folder: 'fashion',
    heading: ['Fashion', 'recommender'],
    kind: 'Computer vision',
    text: 'Matches outfits from photos using OpenCV and ResNet50.',
    url: 'https://github.com/talhamirmd/Fashion-Recomendation-System',
  },
  {
    id: 'medical-recommender',
    folder: 'medical',
    heading: ['Medical', 'recommender'],
    kind: 'AI + healthcare',
    text: 'Suggests a medicine to ask a doctor about, built with Django and NLP.',
    url: 'https://github.com/talhamirmd/Drug-Recomendation',
  },
];

export const certificates: { command: string; heading: string[]; list: Certificate[]; allLabel: string } = {
  command: 'verify --certificates',
  heading: ['Trained, tested,', 'certified.'],
  list: [
    { name: 'Certified Ethical Hacker (CEH)', issuer: 'EC-Council' },
    { name: 'Certified Cloud Security Engineer', issuer: 'EC-Council' },
    {
      name: 'Google Cybersecurity Professional',
      issuer: 'Coursera',
      url: 'https://www.coursera.org/account/accomplishments/professional-cert/0GLI1JCHCD9Y',
    },
    {
      name: 'Fortinet Certified Fundamentals',
      issuer: 'Fortinet',
      url: 'https://www.credly.com/badges/5f0b84b1-0347-4f4a-a11c-02d83674c465',
    },
    { name: 'SOC Analyst Training', issuer: 'Ehack Academy' },
    { name: 'Introduction to Cybersecurity', issuer: 'Cisco' },
    {
      name: 'Cyber Security Training',
      issuer: 'Devtown',
      url: 'https://www.cert.devtown.in/verify/sQzAHJXn',
    },
    {
      name: 'Security internship',
      issuer: 'CDAC',
      url: 'https://c-huk.cdacb.in/certgen/certificatePRCTM.php?hash=MjAyNTA0MDQwMDEwfE1pciBNb2hhbW1lZCBUYWxoYQ%3D%3D',
    },
  ],
  allLabel: 'All badges on Credly',
};

export const contact = {
  command: 'ssh talha@contact',
  heading: ['Let’s talk', 'security.'],
  back: 'Back to Earth',
} as const;

/** The form on the contact page. Visitors leave an email address or a WhatsApp number, and I get an email about it. */
export const contactForm = {
  /**
   * The address of my form at formspree.io, for example 'https://formspree.io/f/abcdwxyz'. It is not a secret.
   * While it is empty, nothing can be sent. The form then says so and shows my email address.
   */
  endpoint: '',
  /** Subject of the email that I get. The address or number of the visitor follows. */
  subject: 'Portfolio: please contact',

  question: 'Want me to reach you?',
  text: 'Give me your email or WhatsApp number and I will contact you.',
  placeholder: 'Email or WhatsApp',
  send: 'Send',

  /** The line below the field. */
  hint: 'Numbers need a country code (+966).',
  noCode: 'Please add the country code (+966).',
  invalid: 'Please enter a full email or number.',
  sending: 'Sending...',
  sent: 'Thank you. I will contact you.',
  /** My email address follows these two. */
  failed: 'That did not work. Please write to',
  notConnected: 'Not connected yet. Please write to',

  /** The message that is ready when somebody clicks that address. The visitor's own address or number follows. */
  mail: { subject: 'Please contact me', text: 'Hi Talha, please contact me here:' },
};

export const closing = {
  openToWork: 'Open to cybersecurity roles',
} as const;

/**
 * All 3D objects are written with these commands: everyday Linux and security
 * tools. Plain characters only. Addresses are private or reserved for examples,
 * so nothing here points at a real target.
 */
export const commands: string[] = [
  // Linux
  'whoami',
  'uname -a',
  'ls -la /var/log',
  'cat /etc/passwd',
  'ps aux --sort=-%cpu | head',
  'top -o %MEM',
  'df -h',
  'history | tail -20',
  'last -n 20',
  'id analyst',
  'chmod 600 ~/.ssh/id_ed25519',
  'sudo chown root:shadow /etc/shadow',
  'sudo usermod -aG adm analyst',
  'find / -perm -4000 -type f 2>/dev/null',
  'grep "Failed password" /var/log/auth.log',
  "awk '{print $1}' access.log | sort | uniq -c",
  'tail -f /var/log/auth.log',
  'journalctl -u ssh --since today',
  'sudo systemctl status wazuh-agent',
  'sudo systemctl restart ssh',
  'crontab -l',
  'tar -czf logs.tar.gz /var/log',
  'sha256sum evidence.img',
  'strings sample.bin | less',
  'python3 manage.py runserver',
  'docker compose up -d',
  'git log --oneline',
  // Network
  'ip addr show eth0',
  'ss -tulpn',
  'lsof -i :443',
  'dig +short mx example.com',
  'whois example.com',
  'curl -I https://example.com',
  'traceroute 10.0.0.1',
  'ssh analyst@10.0.0.5',
  'ssh-keygen -t ed25519',
  'scp report.pdf analyst@10.0.0.5:~',
  'openssl s_client -connect lab.local:443',
  'sudo openvpn --config lab.ovpn',
  'sudo wg show',
  'sudo ufw allow 22/tcp',
  'sudo iptables -L -n -v',
  'sudo nft list ruleset',
  // Watching and defending
  'sudo tcpdump -i eth0 -nn port 443',
  'tshark -r capture.pcap -Y http.request',
  'wireshark -k -i eth0',
  'sudo suricata -c suricata.yaml -i eth0',
  'sudo snort -c snort.conf -i eth0',
  'sudo /var/ossec/bin/wazuh-control status',
  'sudo /var/ossec/bin/wazuh-logtest',
  'sudo fail2ban-client status sshd',
  'sudo lynis audit system',
  'sudo rkhunter --check',
  'clamscan -r /home',
  'yara -r rules.yar /tmp',
  'vol -f memory.raw windows.pslist',
  // Testing, in a lab
  'nmap -sn 10.0.0.0/24',
  'nmap -sV -p- 10.0.0.5',
  'sudo nmap -sS -O 10.0.0.5',
  'nmap --script vuln 10.0.0.5',
  'sqlmap -u "http://lab.local/?id=1" --dbs',
  'zap.sh -cmd -quickurl http://lab.local',
  'burpsuite &',
  'nikto -h http://lab.local',
  'gobuster dir -u http://lab.local -w common.txt',
  'ffuf -u http://lab.local/FUZZ -w words.txt',
  'wpscan --url http://lab.local',
  'hydra -L users.txt -P words.txt ssh://10.0.0.5',
  'john --wordlist=rockyou.txt hashes.txt',
  'hashcat -m 1000 hashes.txt rockyou.txt',
  'msfconsole -q',
  'searchsploit apache 2.4',
  'nc -zv 10.0.0.5 22',
  'enum4linux -a 10.0.0.10',
  'smbclient -L //10.0.0.10',
  'ldapsearch -x -H ldap://10.0.0.10',
  'aircrack-ng -w words.txt capture.cap',
];

/** The flags. Add the same two to the CTF site so that visitors can submit them. */
export const eggs = {
  star: { title: 'You caught a shooting star', flag: 'mmt{l00k_up}' },
  source: {
    greeting: 'you read the source. nice.',
    flag: 'mmt{v13w_s0urc3}',
    where: 'submit it at mmt-ctf.onrender.com',
  },
  face: { wink: ';)', note: 'hey, no poking', denied: 'ACCESS DENIED' },
  satellite: { command: '$ ping satellite', reply: 'Riyadh online, 24 ms' },
  hire: { command: 'sudo hire talha', reply: 'Permission granted.' },
  konami: ['You found the', 'secret code.'],
} as const;

/** The menu, in order. `id` is the section it opens. */
export const navigation = [
  { id: 'about', label: 'about' },
  { id: 'education', label: 'education' },
  { id: 'experience', label: 'experience' },
  { id: 'skills', label: 'skills' },
  { id: 'projects', label: 'projects' },
  { id: 'certificates', label: 'certificates' },
  { id: 'contact', label: 'contact' },
] as const;

/** Last in the menu. Opens in a new tab. */
export const menuLink = { label: 'ctf', url: CTF } as const;
