import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { PENDING_PROMPT_KEY } from '@/lib/assets';
import { errorText, projectsApi } from '@/lib/projects';

export const autorunKey = (id: number) => `atoms_autorun_${id}`;

/** Creates a project from a prompt and opens the workspace; stores the prompt across login if needed. */
export function useStartProject() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const resumed = useRef(false);

  const create = useCallback(
    async (prompt: string) => {
      setBusy(true);
      try {
        const project = await projectsApi.create(prompt);
        sessionStorage.setItem(autorunKey(project.id), prompt);
        navigate(`/project/${project.id}`);
      } catch (e) {
        toast.error('创建项目失败', { description: errorText(e) });
      } finally {
        setBusy(false);
      }
    },
    [navigate],
  );

  const start = useCallback(
    async (prompt: string) => {
      if (loading) return;
      if (!user) {
        localStorage.setItem(PENDING_PROMPT_KEY, prompt);
        toast.message('登录后会自动继续创建你的应用');
        await login();
        return;
      }
      await create(prompt);
    },
    [create, loading, login, user],
  );

  useEffect(() => {
    if (loading || !user || resumed.current) return;
    const pending = localStorage.getItem(PENDING_PROMPT_KEY);
    if (!pending) return;
    resumed.current = true;
    localStorage.removeItem(PENDING_PROMPT_KEY);
    void create(pending);
  }, [create, loading, user]);

  return { start, busy };
}
