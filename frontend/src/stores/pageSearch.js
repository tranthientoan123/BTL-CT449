import { reactive } from "vue";

export const pageSearch = reactive({
  owner: null,
  placeholder: "",
  value: ""
});

let nextId = 0;

export function claimPageSearch(placeholder, value) {
  const id = ++nextId;
  pageSearch.owner = id;
  pageSearch.placeholder = placeholder;
  pageSearch.value = value || "";
  return id;
}

export function releasePageSearch(id) {
  if (pageSearch.owner !== id) return;
  pageSearch.owner = null;
  pageSearch.placeholder = "";
  pageSearch.value = "";
}
