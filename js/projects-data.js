/* =====================================================================
   ACER Innovation Symposium 2027 — project data
   Edit THIS file to change the projects. Nothing in index.html needs to
   change: the project cards, planets, jumper, tables, zone lists and the
   booth counters are all built from the lists below.

   Each project:
     title        Full title shown on the card and in the tables.
     shortTitle   (optional) Shorter name for the zone list and jumper.
     unit         (optional) Owning unit. Leave '' to hide it.
     description  Short description. Leave '' until it is ready; the card
                  hides the description area while it is empty.
     category     One of the keys in PROJECT_CATEGORIES (sets planet colour).
     zone         One of the keys in PROJECT_ZONES (sets location + zone).
     tags         Extra tags shown as chips, e.g. ['AI', 'Data Analytics'].
                  Leave [] for none.

   The order in each list is the order on the page; S/N is numbered
   automatically. Keep text plain (no HTML).
   ===================================================================== */

const PROJECT_CATEGORIES = {
  ops:      'Ops',
  training: 'Training',
  safety:   'Safety',
  admin:    'Admin'
};

const PROJECT_ZONES = {
  secure: { name: 'Classified Zone',     location: 'Mess' },
  open:   { name: 'Non-Classified Zone', location: 'DISCourse' }
};

const PROJECT_GROUPS = [
  {
    id: 'tier1',
    heading: 'Tier 1 Projects (Endorsed) WY 26/27',
    cardTag: 'Tier 1 · Endorsed',
    cardLabel: 'Tier 1 project',          // screen-reader label prefix
    titleColumn: 'Project Title',         // table column heading
    projects: [
      {
        title: 'Project Lantern',
        unit: 'HQ1387',
        description: '',
        category: 'ops',
        zone: 'secure',
        tags: []
      },
      {
        title: 'Project DIGLETT',
        unit: 'HQ1387',
        description: '',
        category: 'ops',
        zone: 'secure',
        tags: []
      },
      {
        title: 'Project LATTICE',
        unit: 'HQ1503',
        description: '',
        category: 'training',
        zone: 'open',
        tags: []
      },
      {
        title: 'Ship Entity Exploration Knowledge Extraction Repository (SEEKER)',
        shortTitle: 'SEEKER',
        unit: 'SAC',
        description: '',
        category: 'ops',
        zone: 'secure',
        tags: []
      },
      {
        title: 'Hydra XML Info Viewer (Hydra XIV)',
        shortTitle: 'Hydra XIV',
        unit: 'SAC',
        description: '',
        category: 'ops',
        zone: 'secure',
        tags: []
      },
      {
        title: 'Safety Otter',
        unit: 'Ops Br',
        description: '',
        category: 'safety',
        zone: 'open',
        tags: []
      }
    ]
  },
  {
    id: 'hack26',
    heading: 'HACK 26 Top 3 Winners',
    cardTag: '#HACK26 Top 3',
    cardLabel: 'HACK 26 winner',
    titleColumn: 'Team / Project Title',
    projects: [
      {
        title: 'Team 3 - Admin Hub',
        description: '',
        category: 'admin',
        zone: 'open',
        tags: []
      },
      {
        title: 'Team 10 - ACERVerse',
        description: '',
        category: 'admin',
        zone: 'open',
        tags: []
      },
      {
        title: 'Team 2 - HR Parade State',
        description: '',
        category: 'admin',
        zone: 'open',
        tags: []
      }
    ]
  }
];
