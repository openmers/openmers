import type { CompanyFormModel, CompanyMembershipModel } from "./accountCompany"

export type AccountCompanyProps = {
  lang: string
  defaultLang: string
  canonicalPath: string
  title: string
  description: string
  accountPath: string
  companyPath: string
  signInPath: string
  statusMessage: string | null
  errorMessage: string | null
  membership: CompanyMembershipModel | null
  form: CompanyFormModel
}

export type AccountCompanyResult =
  | { response: Response }
  | { view: "missing"; lang: string; defaultLang: string }
  | { view: "company"; props: AccountCompanyProps }
