import type { CompanyFormModel, CompanyMembershipModel } from "./accountCompany"
import type { CompanyApprovalModel } from "./companyApprovals"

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
  memberships: CompanyMembershipModel[]
  form: CompanyFormModel
  approvals: CompanyApprovalModel[]
}

export type AccountCompanyResult =
  | { response: Response }
  | { view: "missing"; lang: string; defaultLang: string }
  | { view: "company"; props: AccountCompanyProps }
