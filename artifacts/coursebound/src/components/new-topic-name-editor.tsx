import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Check, Loader2, X } from 'lucide-react';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { errorText } from '@/lib/app-state';

/** Naming an empty topic saves it without submitting a question to the tutor. */
export function NewTopicNameEditor({ onSave, onCancel }: {
  onSave: (title: string) => Promise<unknown>;
  onCancel: () => void;
}) {
  const form = useForm({ defaultValues: { title: 'New topic' } });
  const { setFocus, formState: { isSubmitting, errors } } = form;
  useEffect(() => { setFocus('title', { shouldSelect: true }); }, [setFocus]);

  const save = form.handleSubmit(async ({ title }) => {
    try {
      await onSave(title.trim());
      onCancel();
    } catch (error) {
      form.setError('root', { message: errorText(error) });
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={save} aria-label="Name your topic" data-testid="form-new-topic-name" className="w-full max-w-2xl"
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) {
            if (event.key === 'Enter') event.preventDefault();
            return;
          }
          if (event.key === 'Escape' && !isSubmitting) { event.preventDefault(); onCancel(); }
        }}>
        <div className="flex items-start gap-1.5">
          <FormField control={form.control} name="title"
            rules={{ validate: (value) => !!value.trim() || 'Enter a topic name.', maxLength: { value: 120, message: 'Use 120 characters or fewer.' } }}
            render={({ field }) => (
              <FormItem className="min-w-0 flex-1">
                <FormLabel className="sr-only">Topic title</FormLabel>
                <FormControl>
                  <input {...field} maxLength={120} disabled={isSubmitting} data-testid="input-new-topic-name"
                    className="w-full min-w-0 rounded-md border border-primary bg-background px-2 py-1 font-display text-2xl font-semibold leading-tight outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60 md:text-[2rem]" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />
          <button type="submit" disabled={isSubmitting} aria-label="Save topic name" data-testid="button-save-new-topic-name"
            className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground disabled:opacity-50">
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          </button>
          <button type="button" onClick={onCancel} disabled={isSubmitting} aria-label="Cancel rename" data-testid="button-cancel-new-topic-name"
            className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary disabled:opacity-50">
            <X className="h-4 w-4" />
          </button>
        </div>
        {errors.root && <p role="alert" data-testid="status-new-topic-name-error" className="mt-2 text-sm text-destructive">{errors.root.message}</p>}
      </form>
    </Form>
  );
}
