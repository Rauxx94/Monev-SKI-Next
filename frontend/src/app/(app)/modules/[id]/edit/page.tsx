import ModuleFormPage from '@/components/modules/ModuleFormPage';

interface EditModulePageProps {
  params: Promise<{ id: string }>;
}

export default async function EditModulePage({ params }: EditModulePageProps) {
  const { id } = await params;
  return <ModuleFormPage moduleId={id} />;
}
