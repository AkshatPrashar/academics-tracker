import { useMemo, useState } from 'react';
import { Plus, Lock, LockOpen, Crown, UserMinus, Pencil, Trash2, Search, ArrowRight, Users } from 'lucide-react';
import { useGet, useInvalidate } from '../../lib/queries.js';
import { post, put, del } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { Avatar, Badge, Button, Card, CardHeader, ConfirmButton, EmptyState, IconButton, Input, Modal, PageLoader, Select, ErrorState } from '../../components/ui.jsx';
import { cn, plural } from '../../lib/utils.js';
import { FORMATION_LABEL } from './shared.jsx';

export default function TeamsTab({ project, teams, projectKey }) {
  const toast = useToast();
  const invalidate = useInvalidate();
  const eligible = useGet(`${projectKey}/eligible-students`);
  const [query, setQuery] = useState('');
  const [newTeam, setNewTeam] = useState(false);
  const [renaming, setRenaming] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run(fn, ok) {
    setBusy(true);
    try {
      await fn();
      invalidate('/api/projects');
      if (ok) toast.success(ok);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  const setMembers = (team, memberIds, ok) => run(() => put(`${projectKey}/teams/${team.id}`, { memberIds }), ok);
  const setLeader = (team, leaderId) => run(() => put(`${projectKey}/teams/${team.id}`, { leaderId }), 'Leader updated');
  const removeTeam = (team) => run(() => del(`${projectKey}/teams/${team.id}`), `Deleted ${team.name}`);
  const toggleLock = () => run(() => put(`${projectKey}/lock-teams`, { locked: !project.teamsLocked }), project.teamsLocked ? 'Teams unlocked. Students can join and leave again.' : 'Teams locked. Only you can change them now.');

  const students = eligible.data?.students || [];
  const unplaced = students.filter((s) => !s.team);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => [s.name, s.email, s.rollNo, s.section, s.team?.name].filter(Boolean).some((v) => v.toLowerCase().includes(q)));
  }, [students, query]);

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="text-sm text-slate-600">
          <span className="font-medium text-slate-900">{FORMATION_LABEL[project.teamFormation]}.</span>{' '}
          {project.teamsLocked ? 'Teams are locked: students can no longer create, join or leave teams.' : project.teamFormation === 'teacher' ? 'Only you can place students.' : 'Students can create or join a team until you lock them.'}
          {eligible.data && <span className="ml-1 text-slate-500">{plural(unplaced.length, 'student')} without a team.</span>}
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant={project.teamsLocked ? 'secondary' : 'secondary'} icon={project.teamsLocked ? LockOpen : Lock} loading={busy} onClick={toggleLock}>{project.teamsLocked ? 'Unlock teams' : 'Lock teams'}</Button>
          <Button size="sm" icon={Plus} onClick={() => setNewTeam(true)}>New team</Button>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div>
          {teams.length === 0 ? (
            <EmptyState icon={Users} title="No teams yet" body={project.teamFormation === 'teacher' ? 'Create teams and place students in them.' : 'Create teams here, or let students form their own once the project is published.'} action={<Button icon={Plus} onClick={() => setNewTeam(true)}>New team</Button>} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {teams.map((team) => {
                const full = team.size >= project.teamSize;
                return (
                  <Card key={team.id} className="flex flex-col">
                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-4 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-slate-900">{team.name}</h3>
                          <IconButton size="sm" icon={Pencil} label="Rename team" onClick={() => setRenaming(team)} />
                        </div>
                        <div className="text-xs text-slate-500">{plural(team.entryCount, 'entry', 'entries')} posted</div>
                      </div>
                      <Badge tone={full ? 'emerald' : team.size === 0 ? 'rose' : 'amber'}>{team.size}/{project.teamSize}</Badge>
                    </div>
                    <ul className="flex-1 divide-y divide-slate-100">
                      {team.members.map((m) => (
                        <li key={m.id} className="group flex items-center gap-2.5 px-4 py-2">
                          <Avatar name={m.name} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 truncate text-sm text-slate-800">
                              {m.name}
                              {team.leaderId === m.id && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-label="Team leader" />}
                            </div>
                            <div className="text-xs text-slate-500">{m.rollNo || m.email}</div>
                          </div>
                          <div className="flex shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                            {team.leaderId !== m.id && <IconButton size="sm" icon={Crown} label="Make leader" onClick={() => setLeader(team, m.id)} />}
                            <IconButton size="sm" icon={UserMinus} label="Remove from team" className="hover:text-rose-600" onClick={() => setMembers(team, team.members.filter((x) => x.id !== m.id).map((x) => x.id), `Removed ${m.name}`)} />
                          </div>
                        </li>
                      ))}
                      {team.members.length === 0 && <li className="px-4 py-4 text-center text-xs text-slate-500">No members. Add students from the list.</li>}
                    </ul>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
                      <Button size="xs" variant="ghost" icon={ArrowRight} to={`/teach/projects/${project._id}/teams/${team.id}`}>Open timeline</Button>
                      {team.entryCount > 0 ? (
                        <span title="This team has posted work, so it can't be deleted. Move or remove its members instead." className="cursor-not-allowed">
                          <Button size="xs" variant="dangerGhost" icon={Trash2} disabled>Delete</Button>
                        </span>
                      ) : (
                        <ConfirmButton size="xs" label="Delete" confirmLabel="Delete team" icon={Trash2} onConfirm={() => removeTeam(team)} />
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <Card className="self-start">
          <CardHeader title="Eligible students" subtitle="This project's year and sections" />
          <div className="border-b border-slate-100 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input className="pl-9" placeholder="Search name, roll no, team…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
          {eligible.isLoading ? (
            <PageLoader />
          ) : eligible.error ? (
            <div className="p-3"><ErrorState error={eligible.error} retry={eligible.refetch} /></div>
          ) : (
            <ul className="scroll-thin max-h-[32rem] divide-y divide-slate-100 overflow-y-auto">
              {filtered.map((s) => (
                <li key={s.id} className="flex items-center gap-2.5 px-4 py-2">
                  <Avatar name={s.name} size="sm" tone={s.team ? 'slate' : 'indigo'} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm text-slate-800">{s.name}</div>
                    <div className="text-xs text-slate-500">{s.rollNo || s.email}{s.section ? ` · ${s.section}` : ''}</div>
                  </div>
                  <Select
                    aria-label={`Place ${s.name}`}
                    className={cn('h-8 w-32 text-xs', !s.team && 'ring-indigo-300')}
                    value={s.team?.id || ''}
                    disabled={busy}
                    onChange={(e) => {
                      const target = teams.find((t) => t.id === e.target.value);
                      if (target) setMembers(target, [...target.members.map((m) => m.id), s.id], s.team ? `Moved ${s.name} to ${target.name}` : `Added ${s.name} to ${target.name}`);
                      else if (s.team) {
                        const from = teams.find((t) => t.id === s.team.id);
                        setMembers(from, from.members.filter((m) => m.id !== s.id).map((m) => m.id), `Removed ${s.name}`);
                      }
                    }}
                  >
                    <option value="">{s.team ? 'Remove' : 'Add to team…'}</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id} disabled={t.id !== s.team?.id && t.size >= project.teamSize}>
                        {t.name} ({t.size}/{project.teamSize})
                      </option>
                    ))}
                  </Select>
                </li>
              ))}
              {filtered.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">{students.length ? 'No one matches that search.' : 'No students match this project\'s year and sections.'}</li>}
            </ul>
          )}
        </Card>
      </div>

      <TeamNameModal
        open={newTeam || !!renaming}
        team={renaming}
        defaultName={`Team ${teams.length + 1}`}
        onClose={() => { setNewTeam(false); setRenaming(null); }}
        onSave={(name) =>
          run(
            () => (renaming ? put(`${projectKey}/teams/${renaming.id}`, { name }) : post(`${projectKey}/teams`, { name })),
            renaming ? 'Team renamed' : `Created ${name}`
          ).then(() => { setNewTeam(false); setRenaming(null); })
        }
      />
    </div>
  );
}

function TeamNameModal({ open, team, defaultName, onClose, onSave }) {
  const [name, setName] = useState('');
  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setName(team ? team.name : defaultName);
  }
  return (
    <Modal open={open} onClose={onClose} title={team ? 'Rename team' : 'New team'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="team-name">{team ? 'Save' : 'Create team'}</Button></>}>
      <form id="team-name" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave(name.trim()); }} className="space-y-3">
        <Input label="Team name" autoFocus required value={name} onChange={(e) => setName(e.target.value)} />
        {!team && <p className="text-xs text-slate-500">Add students to it from the eligible list once it exists.</p>}
      </form>
    </Modal>
  );
}
