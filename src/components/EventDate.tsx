import { formatDate, formatEventDate } from '@/lib/date';

export default function EventDate({ date, showWeekday = false }: { date: string; showWeekday?: boolean }) {
  return <time dateTime={date}>{showWeekday ? formatEventDate(date) : formatDate(date)}</time>;
}
