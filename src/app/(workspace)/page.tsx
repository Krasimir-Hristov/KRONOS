import type { Metadata } from 'next';
import { WorkspaceHomeView } from '@/features/auth';

export const metadata: Metadata = {
  title: 'Workspace | KRONOS',
  description:
    'Protected KRONOS workspace: AI supervisor, documents, personal memory, and encrypted vault.',
};

const WorkspaceHomePage = () => {
  return <WorkspaceHomeView />;
};

export default WorkspaceHomePage;
