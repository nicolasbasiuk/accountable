from fastapi import APIRouter, Query

from accountable import search

router = APIRouter(prefix="/api/search")


@router.get("")
def get_search(q: str = Query(max_length=200)):
    return search.search(q)
