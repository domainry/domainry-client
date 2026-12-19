import { useCreation } from 'ahooks';
import { type DependencyList, useLayoutEffect, useReducer, useRef } from 'react';

interface ResourceOwner<Resource> {
  resource: Resource | undefined;
}

export function useEffectOwnedResource<Resource>(
  createResource: () => Resource | undefined,
  disposeResource: (resource: Resource) => void,
  dependencies: DependencyList,
): Resource | undefined {
  const owner = useCreation<ResourceOwner<Resource>>(
    () => ({ resource: undefined }),
    dependencies,
  );
  const createResourceRef = useRef(createResource);
  createResourceRef.current = createResource;
  const disposeResourceRef = useRef(disposeResource);
  disposeResourceRef.current = disposeResource;
  const [, renderOwnedResource] = useReducer((version: number) => version + 1, 0);

  const resource = owner.resource;

  useLayoutEffect(() => {
    const nextResource = createResourceRef.current();
    const disposeNextResource = disposeResourceRef.current;
    owner.resource = nextResource;
    renderOwnedResource();

    return () => {
      if (owner.resource === nextResource) {
        owner.resource = undefined;
      }
      if (nextResource) {
        disposeNextResource(nextResource);
      }
    };
  }, [owner]);

  return resource;
}
