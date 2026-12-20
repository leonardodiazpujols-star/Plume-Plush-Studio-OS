-- Display names for the two founders (only fills a blank name; never overwrites one already set)
update public.profiles set full_name = 'Leo'  where email = 'leonardo@plumeplush.com' and coalesce(full_name, '') = '';
update public.profiles set full_name = 'Anna' where email = 'anna@plumeplush.com'     and coalesce(full_name, '') = '';
