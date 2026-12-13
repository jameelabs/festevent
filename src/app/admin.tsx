import { Redirect } from 'expo-router';

export default function AdminAliasRedirect() {
  return <Redirect href={'/(admin)' as any} />;
}
