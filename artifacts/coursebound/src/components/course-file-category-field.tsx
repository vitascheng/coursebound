import { useId, useState } from 'react';
import type { CourseFileResource } from '@workspace/api-client-react';
import { resourceCategory } from '@/lib/course-files';

const SUGGESTED = ['Textbook', 'Lecture slides', 'Lecture notes', 'Readings', 'Assignments', 'Practice problems', 'Recordings', 'Other'];

export function CourseFileCategoryField({ resources, value, onChange, disabled }: {
  resources: CourseFileResource[]; value: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  const id = useId();
  const [adding, setAdding] = useState(false);
  const categories = [...new Map([...SUGGESTED, ...resources.map(resourceCategory), ...(value.trim() && !adding ? [value] : [])]
    .map((name) => [name.toLocaleLowerCase(), name])).values()];
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-xs font-semibold">Category</label>
      <select id={id} value={adding ? 'new' : value ? String(categories.indexOf(value)) : ''} disabled={disabled} data-testid="select-file-category"
        onChange={(e) => {
          const custom = e.target.value === 'new';
          setAdding(custom);
          onChange(custom ? '' : categories[Number(e.target.value)]);
        }}
        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary">
        <option value="" disabled>Choose a category</option>
        {categories.map((name, i) => <option key={name} value={i}>{name}</option>)}
        <option value="new">+ Add a category…</option>
      </select>
      {adding && <label className="block">
        <span className="text-xs font-semibold">New category name</span>
        <input autoFocus value={value} onChange={(e) => onChange(e.target.value)} maxLength={80} disabled={disabled}
          placeholder="e.g. Weekly worksheets" data-testid="input-new-file-category"
          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
      </label>}
      <p className="text-xs text-muted-foreground">Choose by teaching purpose, not file format. New categories become reusable when you upload or save.</p>
    </div>
  );
}
