import { Alert, Button, Container, Heading, SkeletonCard, toast } from "@openmers/ui"
import { Check, RefreshCw, X } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { isStaleWrite, toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import { RecordFieldsCard } from "../customFields/RecordFieldsCard"
import { PageColumns } from "../shell/PageColumns"
import { usePageTitle } from "../shell/usePageTitle"
import { CompanyAddresses } from "./CompanyAddresses"
import { CompanyFields } from "./CompanyFields"
import { CompanyMembers } from "./CompanyMembers"
import {
  buildCompanyUpdate,
  type CompanyFormValues,
  type CompanyStatus,
  type CompanyDetail as Detail,
  type FieldErrors,
  limitOf,
  toCompanyValues,
} from "./companiesForm"

/** One company: editable record fields (version checked) plus its membership list. */
export function CompanyDetail({ id }: { id: string }) {
  const query = useQuery(rpc.admin.companies.get.queryOptions({ input: { id } }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />
  return <EditCompany key={query.data.company.id} company={query.data.company} />
}

function EditCompany({ company }: { company: Detail }) {
  const queryClient = useQueryClient()
  const { canGlobal } = usePermissions()
  const canSave = canGlobal("customers:write")
  const [base, setBase] = useState(company)
  const [values, setValues] = useState<CompanyFormValues>(() => toCompanyValues(company))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [conflict, setConflict] = useState(false)
  usePageTitle(base.name)
  const channelCurrency = useChannelCurrency()
  // A stored limit keeps the currency it was given in.
  const currencies = {
    credit: base.creditLimit?.currency ?? channelCurrency,
    approval: base.approvalLimit?.currency ?? channelCurrency,
  }
  function update<K extends keyof CompanyFormValues>(key: K, value: CompanyFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  const save = useMutation({
    mutationFn: () =>
      rpc.admin.companies.update(buildCompanyUpdate(base, values, currencies).input),
    onSuccess: (result) => {
      const terms = values.paymentTermsDays.trim()
      setBase((current) => ({
        ...current,
        name: values.name.trim(),
        taxId: values.taxId.trim() === "" ? null : values.taxId.trim(),
        taxIdType: values.taxIdType.trim() === "" ? null : values.taxIdType.trim(),
        paymentTermsDays: terms === "" ? null : Number(terms),
        creditLimit: currencies.credit
          ? limitOf(values.creditLimit, currencies.credit)
          : current.creditLimit,
        approvalLimit: currencies.approval
          ? limitOf(values.approvalLimit, currencies.approval)
          : current.approvalLimit,
        priceListId: values.priceListId.trim() === "" ? null : values.priceListId.trim(),
        status: values.status,
        version: result.version,
      }))
      setConflict(false)
      toast.success(m.company_saved())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.companies.get.key({ input: { id: company.id } }),
      })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.companies.list.key() })
    },
    onError: (error) => {
      if (isStaleWrite(error)) {
        setConflict(true)
        return
      }
      setErrors({ form: toApiError(error).message })
    },
  })
  const decision = useMutation({
    mutationFn: (status: CompanyStatus) =>
      rpc.admin.companies.update({ id: base.id, version: base.version, patch: { status } }),
    onSuccess: (result, status) => {
      setBase((current) => ({ ...current, status, version: result.version }))
      setValues((current) => ({ ...current, status }))
      setConflict(false)
      toast.success(status === "approved" ? m.company_approved() : m.company_rejected())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.companies.get.key({ input: { id: company.id } }),
      })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.companies.list.key() })
    },
    onError: (error) => {
      if (isStaleWrite(error)) {
        setConflict(true)
        return
      }
      setErrors({ form: toApiError(error).message })
    },
  })
  async function reload() {
    const fresh = await rpc.admin.companies.get({ id: company.id })
    setBase(fresh.company)
    setValues(toCompanyValues(fresh.company))
    setErrors({})
    setConflict(false)
  }

  function submit() {
    const found = buildCompanyUpdate(base, values).errors
    setErrors(found)
    if (Object.keys(found).length > 0) return
    save.mutate()
  }

  return (
    <PageColumns
      main={
        <>
          <Container className="flex flex-wrap items-center gap-3">
            <Heading level="h1">{base.name}</Heading>
            {base.status === "pending" && canSave ? (
              <div className="ms-auto flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="small"
                  isLoading={decision.isPending && decision.variables === "approved"}
                  disabled={decision.isPending}
                  onClick={() => decision.mutate("approved")}
                >
                  <Check aria-hidden />
                  {m.approve()}
                </Button>
                <Button
                  type="button"
                  size="small"
                  variant="danger"
                  isLoading={decision.isPending && decision.variables === "suspended"}
                  disabled={decision.isPending}
                  onClick={() => decision.mutate("suspended")}
                >
                  <X aria-hidden />
                  {m.reject()}
                </Button>
              </div>
            ) : null}
            {canSave ? (
              <Button
                type="button"
                className={base.status === "pending" ? undefined : "ms-auto"}
                size="small"
                isLoading={save.isPending}
                onClick={submit}
              >
                {m.save()}
              </Button>
            ) : null}
          </Container>
          {conflict ? (
            <Container className="flex flex-wrap items-center gap-3">
              <Alert variant="warning">{m.someone_else_saved_this_company_while_you_were()}</Alert>
              <Button type="button" variant="secondary" onClick={() => void reload()}>
                <RefreshCw aria-hidden />
                {m.reload()}
              </Button>
            </Container>
          ) : null}
          {errors.form ? (
            <Container>
              <Alert variant="error">{errors.form}</Alert>
            </Container>
          ) : null}
          <CompanyFields
            values={values}
            errors={errors}
            canSave={canSave}
            currencies={currencies}
            owed={base.owed}
            update={update}
          />
          <RecordFieldsCard entity="company" id={base.id} canWrite={canSave} />
        </>
      }
      aside={
        <>
          <CompanyMembers companyId={base.id} members={company.members} canWrite={canSave} />
          <CompanyAddresses companyId={base.id} addresses={company.addresses} canWrite={canSave} />
        </>
      }
    />
  )
}
