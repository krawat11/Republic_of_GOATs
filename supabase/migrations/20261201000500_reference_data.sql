-- Republic of GOATs: reference data every environment needs (groups, launch categories,
-- subtopics, question templates, tunable rules). Seed POLLS are Discovery's job (content/).
-- Owner: Lead. Edit categories through the admin panel once it exists; this is the launch set.

insert into public.groups (slug, name, sort_order) values
  ('sport', 'Sport', 1),
  ('music', 'Music', 2),
  ('film-and-tv', 'Film and TV', 3),
  ('games', 'Games', 4),
  ('food-and-drink', 'Food and drink', 5),
  ('places', 'Places', 6),
  ('books', 'Books', 7),
  ('history', 'History', 8),
  ('science-and-tech', 'Science and tech', 9),
  ('ideas', 'Ideas', 10);

insert into public.categories (group_id, slug, name, sort_order)
select g.id, c.slug, c.name, c.sort_order
from (values
  ('sport', 'football', 'Football', 1),
  ('sport', 'basketball', 'Basketball', 2),
  ('sport', 'tennis', 'Tennis', 3),
  ('sport', 'motorsport', 'Motorsport', 4),
  ('sport', 'combat-sports', 'Combat sports', 5),
  ('music', 'hip-hop', 'Hip-hop', 1),
  ('music', 'rock', 'Rock', 2),
  ('music', 'pop', 'Pop', 3),
  ('film-and-tv', 'movies', 'Movies', 1),
  ('film-and-tv', 'tv-series', 'TV series', 2),
  ('film-and-tv', 'animation-and-anime', 'Animation and anime', 3),
  ('games', 'video-games', 'Video games', 1),
  ('food-and-drink', 'food', 'Food', 1),
  ('places', 'cities-and-travel', 'Cities and travel', 1),
  ('places', 'architecture', 'Architecture', 2),
  ('books', 'books', 'Books', 1),
  ('history', 'history', 'History', 1),
  ('science-and-tech', 'science', 'Science', 1),
  ('science-and-tech', 'tech', 'Tech', 2),
  ('ideas', 'philosophy-and-ideas', 'Philosophy and ideas', 1)
) as c (group_slug, slug, name, sort_order)
join public.groups g on g.slug = c.group_slug;

insert into public.subtopics (category_id, slug, name, sort_order)
select c.id, s.slug, s.name, s.sort_order
from (values
  ('football', 'players', 'Players', 1), ('football', 'positions', 'Positions', 2),
  ('football', 'clubs-and-stadiums', 'Clubs and stadiums', 3), ('football', 'kits-and-design', 'Kits and design', 4),
  ('football', 'managers-and-officials', 'Managers and officials', 5), ('football', 'moments', 'Moments', 6),
  ('basketball', 'players', 'Players', 1), ('basketball', 'positions', 'Positions', 2),
  ('basketball', 'teams', 'Teams', 3), ('basketball', 'coaches', 'Coaches', 4), ('basketball', 'moments', 'Moments', 5),
  ('tennis', 'players', 'Players', 1), ('tennis', 'shots', 'Shots', 2), ('tennis', 'matches-and-rivalries', 'Matches and rivalries', 3),
  ('motorsport', 'drivers', 'Drivers', 1), ('motorsport', 'cars-and-teams', 'Cars and teams', 2),
  ('motorsport', 'circuits', 'Circuits', 3), ('motorsport', 'moments', 'Moments', 4),
  ('combat-sports', 'boxing', 'Boxing', 1), ('combat-sports', 'mma', 'MMA', 2), ('combat-sports', 'fights', 'Fights', 3),
  ('hip-hop', 'artists', 'Artists', 1), ('hip-hop', 'albums', 'Albums', 2), ('hip-hop', 'songs-and-verses', 'Songs and verses', 3),
  ('hip-hop', 'producers', 'Producers', 4),
  ('rock', 'bands', 'Bands', 1), ('rock', 'musicians', 'Musicians', 2), ('rock', 'albums', 'Albums', 3),
  ('pop', 'artists', 'Artists', 1), ('pop', 'songs', 'Songs', 2), ('pop', 'videos', 'Music videos', 3),
  ('movies', 'films', 'Films', 1), ('movies', 'people', 'Directors and actors', 2), ('movies', 'craft', 'Scores and craft', 3),
  ('movies', 'characters', 'Characters', 4),
  ('tv-series', 'series', 'Series', 1), ('tv-series', 'characters', 'Characters', 2), ('tv-series', 'moments', 'Episodes and finales', 3),
  ('animation-and-anime', 'films', 'Animated films', 1), ('animation-and-anime', 'anime', 'Anime', 2),
  ('animation-and-anime', 'characters', 'Characters', 3),
  ('video-games', 'games', 'Games', 1), ('video-games', 'hardware', 'Consoles and hardware', 2),
  ('video-games', 'design', 'Design and music', 3),
  ('food', 'dishes', 'Dishes', 1), ('food', 'cuisines', 'Cuisines', 2), ('food', 'street-food', 'Street food', 3),
  ('cities-and-travel', 'cities', 'Cities', 1), ('cities-and-travel', 'transport', 'Transport', 2),
  ('cities-and-travel', 'nature', 'Beaches and nature', 3),
  ('architecture', 'buildings', 'Buildings', 1), ('architecture', 'architects', 'Architects', 2),
  ('architecture', 'structures', 'Bridges and stadiums', 3),
  ('books', 'novels', 'Novels', 1), ('books', 'writers', 'Writers', 2), ('books', 'series', 'Series', 3),
  ('books', 'adaptations', 'Adaptations', 4),
  ('history', 'people', 'People', 1), ('history', 'empires-and-states', 'Empires and states', 2),
  ('history', 'events', 'Events and speeches', 3),
  ('science', 'scientists', 'Scientists', 1), ('science', 'discoveries', 'Discoveries', 2),
  ('science', 'communicators', 'Communicators', 3),
  ('tech', 'inventions', 'Inventions', 1), ('tech', 'products', 'Products', 2), ('tech', 'software', 'Software', 3),
  ('tech', 'founders', 'Founders', 4),
  ('philosophy-and-ideas', 'philosophers', 'Philosophers', 1), ('philosophy-and-ideas', 'ideas', 'Ideas', 2),
  ('philosophy-and-ideas', 'advice', 'Advice and methods', 3)
) as s (category_slug, slug, name, sort_order)
join public.categories c on c.slug = s.category_slug;

-- Template bank. {0}, {1} are the blanks.
insert into public.templates (key, pattern, slot_specs, example, sort_order) values
  ('greatest-of-all-time', 'Who is the greatest {0} of all time?',
   '[{"label":"who","min":2,"max":40,"example":"footballer"}]', 'footballer', 1),
  ('greatest-from', 'Who is the greatest {0} from {1}?',
   '[{"label":"who","min":2,"max":40,"example":"rapper"},{"label":"place","min":2,"max":40,"example":"the UK"}]', 'rapper / the UK', 2),
  ('best-of-all-time', 'What is the best {0} of all time?',
   '[{"label":"thing","min":2,"max":40,"example":"video game"}]', 'video game', 3),
  ('best-of-the-era', 'What is the best {0} of the {1}?',
   '[{"label":"thing","min":2,"max":40,"example":"album"},{"label":"era","min":2,"max":40,"example":"1990s"}]', 'album / 1990s', 4),
  ('best-in-place', 'What is the best {0} in {1}?',
   '[{"label":"thing","min":2,"max":40,"example":"biryani"},{"label":"place","min":2,"max":40,"example":"Hyderabad"}]', 'biryani / Hyderabad', 5),
  ('which-has-best', 'Which {0} has the best {1}?',
   '[{"label":"kind","min":2,"max":40,"example":"city"},{"label":"thing","min":2,"max":40,"example":"street food"}]', 'city / street food', 6),
  ('best-for', 'What is the best {0} for {1}?',
   '[{"label":"thing","min":2,"max":40,"example":"programming language"},{"label":"who","min":2,"max":40,"example":"beginners"}]', 'programming language / beginners', 7),
  ('greatest-by', 'What is the greatest {0} by {1}?',
   '[{"label":"thing","min":2,"max":40,"example":"album"},{"label":"by","min":2,"max":40,"example":"Radiohead"}]', 'album / Radiohead', 8),
  ('most-influential', 'Who is the most influential {0} of the {1}?',
   '[{"label":"who","min":2,"max":40,"example":"scientist"},{"label":"era","min":2,"max":40,"example":"20th century"}]', 'scientist / 20th century', 9),
  ('most-underrated', 'What is the most underrated {0}?',
   '[{"label":"thing","min":2,"max":40,"example":"Pixar film"}]', 'Pixar film', 10),
  ('most-overrated', 'What is the most overrated {0}?',
   '[{"label":"thing","min":2,"max":40,"example":"tourist city"}]', 'tourist city', 11);

-- Tunable rules. Engine and Clerk read these instead of hard-coding numbers.
insert into public.app_settings (key, value, description) values
  ('voice', '{"exponent": 0.5, "capShareOfVoters": 0.1}',
   'voice = 1 + min(u^exponent, capShareOfVoters * N)'),
  ('seconds_eligibility', '{"minAccountAgeDays": 3, "requireVerifiedEmail": true, "mustHaveVotedInPoll": true}',
   'Which seconds count toward voice'),
  ('board', '{"joinShare": 0.02, "joinPeople": 5, "smallPollVoters": 50, "smallPollJoinPeople": 3, "exitShare": 0.015, "exitDays": 7, "boardLength": 10}',
   'When answers join and leave the board'),
  ('arguments', '{"minCaseLength": 80, "editMinutes": 15}', 'Make your case rules'),
  ('votes', '{"changeCooldownHours": 24}', 'One change per poll per 24 hours'),
  ('asking', '{"delegateMinVotes": 5, "dailyLimitNew": 1, "dailyLimitProven": 3, "provenPollVoters": 50}',
   'Who can table a motion and how often'),
  ('stars', '{"maxPerCategory": 6, "promoteAfterDays": 30, "promoteTopN": 3}', 'Landmark poll rules'),
  ('neck_and_neck', '{"maxGapShare": 0.03}', 'Top two within 3 points'),
  ('strikes', '{"windowDays": 90, "banAfter": 3, "banDays": 7}', 'Posting bans'),
  ('founding', '{"badgeVoters": 1000}', 'First N voters get the Founding voter badge'),
  ('ai', '{"timeoutMs": 3000, "monthlyBudgetUsd": 50, "autoMergeConfidence": 0.95, "fastModel": "claude-haiku-5-5", "editorModel": "claude-opus-5-5"}',
   'Clerk limits. Over budget or slow means queue for a human'),
  ('daily_ballot', '{"publishUtc": "12:00", "perDay": 2, "autopilot": false}', 'The Daily Ballot');
