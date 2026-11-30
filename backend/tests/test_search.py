def found(api, text: str) -> dict:
    return api.client.get("/api/search", params={"q": text}).json()


def names(answer: dict, kind: str) -> list[str]:
    return [result["name"] for result in answer[kind]["results"]]


def test_finds_each_kind_by_part_of_a_name_in_any_case(api):
    """F2"""
    api.organization("Łukasz Metals")
    api.contact("Łukasz Nowak")
    api.deal("Łukasz renewal")
    api.organization("Łódź Textiles")
    api.organization("Upland Water")
    answer = found(api, "łUK")
    assert names(answer, "organizations") == ["Łukasz Metals"]
    assert names(answer, "contacts") == ["Łukasz Nowak"]
    assert names(answer, "deals") == ["Łukasz renewal"]
    assert names(found(api, "land"), "organizations") == ["Upland Water"]
    assert found(api, "lodz")["organizations"]["count"] == 0


def test_spaces_at_either_end_do_not_count_and_blank_finds_nothing(api):
    """F2"""
    api.organization("Upland Water")
    assert names(found(api, "  upland "), "organizations") == ["Upland Water"]
    for blank in ("", "   "):
        assert found(api, blank) == {
            kind: {"count": 0, "results": []} for kind in ("organizations", "contacts", "deals")
        }


def test_percent_and_underscore_match_only_themselves(api):
    """F2"""
    api.organization("100% Pure")
    api.organization("A_B Ltd")
    api.organization("Abc Ltd")
    assert names(found(api, "%"), "organizations") == ["100% Pure"]
    assert names(found(api, "_"), "organizations") == ["A_B Ltd"]
    assert found(api, "a_c")["organizations"]["count"] == 0


def test_five_of_each_start_matches_first_and_full_counts(api):
    """F3"""
    for name in ("Zeta Acme", "Acme Z", "Acme B", "Beta acme", "Acme A", "Acme A", "Acme C", "Xacme"):
        api.organization(name)
    answer = found(api, "acme")["organizations"]
    assert answer["count"] == 8
    assert [r["name"] for r in answer["results"]] == ["Acme A", "Acme A", "Acme B", "Acme C", "Acme Z"]
    first, second = answer["results"][:2]
    assert first["id"] < second["id"]


def test_each_result_has_its_detail(api):
    """F3"""
    organization = api.organization("Upland Water", industry="Utilities")
    api.contact("Priya Nair", job_title="CFO", organization_id=organization)
    api.deal("Pump upgrade", organization_id=organization)
    answer = found(api, "")  # nothing yet
    assert answer["deals"]["count"] == 0
    assert found(api, "upland")["organizations"]["results"][0]["detail"] == "Utilities"
    assert found(api, "priya")["contacts"]["results"][0]["detail"] == "CFO · Upland Water"
    assert found(api, "pump")["deals"]["results"][0]["detail"] == "Upland Water · New"
    api.contact("Solo Person")
    assert found(api, "solo")["contacts"]["results"][0]["detail"] is None


def test_a_renamed_record_is_found_by_its_new_name(api):
    """F2"""
    organization = api.organization("Old Name")
    api.patch(f"/organizations/{organization}", {"name": "Fresh Name"})
    assert found(api, "old")["organizations"]["count"] == 0
    assert names(found(api, "fresh"), "organizations") == ["Fresh Name"]
