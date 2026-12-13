-- Question 1: What are the free upcoming events, sorted by date?
-- "Upcoming" means the event has not started yet, in Kuwait local time.
select title, area, venue, event_date, start_time
from public.events
where is_free = true
  and (
    event_date > (now() at time zone 'Asia/Kuwait')::date
    or (
      event_date = (now() at time zone 'Asia/Kuwait')::date
      and start_time >= (now() at time zone 'Asia/Kuwait')::time
    )
  )
order by event_date, start_time;

-- Question 2: How many events are available in each category?
select category, count(*) as total_events
from public.events
group by category
order by total_events desc, category;
