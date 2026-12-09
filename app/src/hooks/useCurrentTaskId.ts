import { useParams } from "react-router";

function useCurrentTaskId() {
  const { currentTaskId } = useParams<{ currentTaskId: string }>();
  return currentTaskId;
}

export default useCurrentTaskId;
