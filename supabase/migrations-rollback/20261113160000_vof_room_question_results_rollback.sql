-- Rollback for 20261113160000_vof_room_question_results.sql. Removes the room results table, its two functions and
-- the once-per-room flag. Any stored counts are deleted with the table.
drop function if exists public.vof_list_question_reports(date, integer);
drop function if exists public.vof_report_room_results(jsonb);
drop table if exists public.vof_question_reports;
alter table vof_relay.rooms drop column if exists results_reported_at;
