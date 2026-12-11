import { FesteventLoadingScreen } from '@/components/loading-ui/FesteventLoadingScreen';

type TableSkeletonProps = {
  rows?: number;
  columns?: number;
  compact?: boolean;
};

// Keep the existing exports so page loading states share the same full-screen loader.
export function SsfSkeleton() {
  return <FesteventLoadingScreen />;
}

export function SsfTableSkeleton(_props: TableSkeletonProps) {
  return <FesteventLoadingScreen />;
}

export function SsfProfileSkeleton() {
  return <FesteventLoadingScreen />;
}

export function SsfDashboardSkeleton() {
  return <FesteventLoadingScreen />;
}
