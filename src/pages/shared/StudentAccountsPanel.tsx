import { Pencil, Trash2, UserCheck, UserMinus, Eye } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { ManagedUserDto } from '../../modules/governance/api.ts';
import { AccountStatus } from '../../shared/types/index.ts';
import {
  AlertBanner,
  Button,
  Card,
  Dialog,
  EmptyState,
  TextInput,
} from '../../shared/ui/index.ts';

interface StudentAccountsPanelProps {
  students: ManagedUserDto[];
  canPermanentDelete: boolean;
  onUpdate: (
    userId: string,
    payload: {
      fullName?: string;
      course?: string;
      registrationNumber?: string;
      accountStatus?: AccountStatus;
    },
  ) => Promise<void>;
  onDelete?: (userId: string) => Promise<string>;
}

function StatusBadge({ status }: { status: AccountStatus }) {
  const styles: Record<AccountStatus, string> = {
    [AccountStatus.ACTIVE]: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    [AccountStatus.DEACTIVATED]: 'bg-slate-100 text-slate-700 border-slate-300',
    [AccountStatus.PENDING]: 'bg-amber-50 text-amber-800 border-amber-200',
    [AccountStatus.REJECTED]: 'bg-red-50 text-red-800 border-red-200',
  };
  return (
    <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${styles[status]}`}>
      {status}
    </span>
  );
}

/**
 * Shared student management table for Principal & Professor dashboards.
 * Permanent deletion is rendered ONLY when `canPermanentDelete === true` (Principal only),
 * and backend independently enforces 403 for Professor and Main Admin.
 */
export function StudentAccountsPanel({
  students,
  canPermanentDelete,
  onUpdate,
  onDelete,
}: StudentAccountsPanelProps) {
  const [search, setSearch] = useState('');
  const [viewing, setViewing] = useState<ManagedUserDto | null>(null);
  const [editing, setEditing] = useState<ManagedUserDto | null>(null);
  const [deactivating, setDeactivating] = useState<ManagedUserDto | null>(null);
  const [deleting, setDeleting] = useState<ManagedUserDto | null>(null);

  const [editName, setEditName] = useState('');
  const [editRegNo, setEditRegNo] = useState('');
  const [editCourse, setEditCourse] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const filtered = students.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [s.fullName, s.email, s.registrationNumber ?? '', s.course ?? '']
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  const openEdit = (student: ManagedUserDto) => {
    setEditing(student);
    setEditName(student.fullName);
    setEditRegNo(student.registrationNumber ?? '');
    setEditCourse(student.course ?? '');
    setFeedback(null);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setFeedback(null);
    try {
      await onUpdate(editing.userId, {
        fullName: editName.trim(),
        registrationNumber: editRegNo.trim(),
        course: editCourse.trim(),
      });
      setFeedback({ tone: 'success', text: `Updated ${editing.email}.` });
      setEditing(null);
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async (student: ManagedUserDto, targetStatus: AccountStatus) => {
    setBusy(true);
    setFeedback(null);
    try {
      await onUpdate(student.userId, { accountStatus: targetStatus });
      setFeedback({
        tone: 'success',
        text:
          targetStatus === AccountStatus.DEACTIVATED
            ? `${student.email} deactivated. Record preserved; sign-in is now blocked.`
            : `${student.email} reactivated.`,
      });
      setDeactivating(null);
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting || !onDelete) return;
    setBusy(true);
    setFeedback(null);
    try {
      const msg = await onDelete(deleting.userId);
      setFeedback({ tone: 'success', text: msg });
      setDeleting(null);
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <AlertBanner
          tone={feedback.tone === 'success' ? 'success' : 'error'}
          title={feedback.tone === 'success' ? 'Saved' : 'Action failed'}
          description={feedback.text}
        />
      )}

      <div className="max-w-md">
        <TextInput
          label="Search students"
          placeholder="Search by name, registration number, course, or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching student accounts"
          description="Try clearing your search filter."
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Reg. Number</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                {filtered.map((student) => (
                  <tr key={student.userId}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-kle-navy">{student.fullName}</p>
                      <p className="text-xs text-kle-muted">{student.email}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-kle-slate">
                      {student.registrationNumber ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-kle-slate">{student.course ?? '—'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={student.accountStatus} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setViewing(student)}
                          leftIcon={<Eye className="h-3.5 w-3.5" />}
                        >
                          View
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(student)}
                          leftIcon={<Pencil className="h-3.5 w-3.5" />}
                        >
                          Update
                        </Button>
                        {student.accountStatus === AccountStatus.ACTIVE ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setDeactivating(student)}
                            leftIcon={<UserMinus className="h-3.5 w-3.5" />}
                          >
                            Deactivate
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={busy}
                            onClick={() => void handleToggleStatus(student, AccountStatus.ACTIVE)}
                            leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                          >
                            Reactivate
                          </Button>
                        )}
                        {canPermanentDelete && onDelete && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-red-300 text-red-700 hover:bg-red-50"
                            onClick={() => setDeleting(student)}
                            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                          >
                            Delete
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* View Dialog */}
      <Dialog
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title="Student Account Details"
      >
        {viewing && (
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs font-medium text-kle-muted">Full Name</dt>
              <dd className="font-semibold text-kle-navy">{viewing.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-kle-muted">Unique College Registration Number</dt>
              <dd className="font-mono text-kle-slate">{viewing.registrationNumber ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-kle-muted">Course</dt>
              <dd className="text-kle-slate">{viewing.course ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-kle-muted">Email</dt>
              <dd className="text-kle-slate">{viewing.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-kle-muted">Account Status</dt>
              <dd className="mt-1"><StatusBadge status={viewing.accountStatus} /></dd>
            </div>
            <div className="pt-3 flex justify-end">
              <Button variant="primary" size="sm" onClick={() => setViewing(null)}>Close</Button>
            </div>
          </dl>
        )}
      </Dialog>

      {/* Edit Dialog */}
      <Dialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Update Student Account"
      >
        {editing && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <TextInput label="Full name" value={editName} onChange={(e) => setEditName(e.target.value)} required />
            <TextInput
              label="Unique college registration number"
              value={editRegNo}
              onChange={(e) => setEditRegNo(e.target.value)}
              required
            />
            <TextInput label="Course" value={editCourse} onChange={(e) => setEditCourse(e.target.value)} required />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" variant="primary" loading={busy}>Save Changes</Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Deactivate Confirmation */}
      <Dialog
        open={Boolean(deactivating)}
        onClose={() => setDeactivating(null)}
        title="Confirm Student Deactivation"
      >
        {deactivating && (
          <div className="space-y-4 text-sm text-kle-slate">
            <p>
              Deactivate <strong className="text-kle-navy">{deactivating.fullName}</strong> ({deactivating.email})?
              Their account record will be preserved, but sign-in will be blocked and active sessions revoked.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeactivating(null)}>Cancel</Button>
              <Button
                variant="accent"
                loading={busy}
                onClick={() => void handleToggleStatus(deactivating, AccountStatus.DEACTIVATED)}
              >
                Confirm Deactivate
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Permanent Delete Confirmation (Principal ONLY) */}
      <Dialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Confirm Permanent Student Deletion"
      >
        {deleting && (
          <div className="space-y-4 text-sm text-kle-slate">
            <AlertBanner
              tone="warning"
              title="Permanent action · Retention notice"
              description="This permanently removes the student account record. Historical event registrations and other linked records will NOT be silently deleted and require a separate retention decision."
            />
            <p>
              Permanently delete <strong className="text-kle-navy">{deleting.fullName}</strong> ({deleting.registrationNumber ?? deleting.email})?
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
              <Button
                variant="primary"
                className="bg-red-700 hover:bg-red-800"
                loading={busy}
                onClick={() => void handleConfirmDelete()}
              >
                Permanently Delete Student
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
