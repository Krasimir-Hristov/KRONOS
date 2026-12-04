import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { WorkspaceHomeView } from '@/features/auth';

export const generateMetadata = async (): Promise<Metadata> => {
  const tWorkspace = await getTranslations('workspace');
  return {
    title: tWorkspace('metaTitle'),
    description: tWorkspace('metaDescription'),
  };
};

const WorkspaceHomePage = () => {
  return <WorkspaceHomeView />;
};

export default WorkspaceHomePage;
