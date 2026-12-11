import { FesteventLoadingScreen } from '@/components/loading-ui/FesteventLoadingScreen';
import { useCanvasStore } from '../Stores/canvasStore';

export default function CanvasSkeleton() {
  const { hydrationComplete } = useCanvasStore();
  return hydrationComplete ? null : <FesteventLoadingScreen />;
}
