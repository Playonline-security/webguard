import time
from collections import defaultdict, deque
from collections.abc import Callable

from fastapi import HTTPException, Request

from .config import settings


# El límite es local al proceso; con varias instancias cada una mantiene
# su propia ventana y no se comparte el estado.
class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def hit(self, key: str, limit: int, window: int = 60) -> tuple[bool, int]:
        now = time.monotonic()
        bucket = self._hits[key]
        while bucket and now - bucket[0] >= window:
            bucket.popleft()
        if len(bucket) >= limit:
            retry_after = max(1, int(window - (now - bucket[0])))
            return False, retry_after
        bucket.append(now)
        return True, 0


limiter = SlidingWindowLimiter()


def rate_limit(category: str, limit: int) -> Callable[[Request], None]:
    def dependency(request: Request) -> None:
        if not settings.rate_limit_enabled:
            return
        client = request.client.host if request.client else "unknown"
        allowed, retry_after = limiter.hit(f"{category}:{client}", limit)
        if not allowed:
            raise HTTPException(
                status_code=429,
                detail={
                    "code": "rate_limited",
                    "message": "Demasiadas solicitudes. Intente nuevamente.",
                },
                headers={"Retry-After": str(retry_after)},
            )

    return dependency
