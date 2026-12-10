import { Segmented } from '../components/ui';
import { DailyCheckinForm } from './DailyCheckin';
import { WeeklyCheckinForm } from './WeeklyCheckin';
import { PhotoCompare } from './PhotoCompare';

export type CheckinPage = 'daily' | 'weekly' | 'photos';

export function CheckIn({ page, setPage, onSaved }: { page: CheckinPage; setPage: (p: CheckinPage) => void; onSaved: () => void }) {
  return (
    <div className="page">
      <header className="page-head">
        <h1>צ׳ק-אין</h1>
      </header>
      <Segmented<CheckinPage>
        value={page}
        onChange={setPage}
        options={[
          { value: 'daily', label: 'יומי' },
          { value: 'weekly', label: 'שבועי' },
          { value: 'photos', label: 'השוואת תמונות' },
        ]}
      />
      {page === 'daily' && <DailyCheckinForm onSaved={onSaved} />}
      {page === 'weekly' && <WeeklyCheckinForm onSaved={onSaved} />}
      {page === 'photos' && <PhotoCompare />}
    </div>
  );
}
