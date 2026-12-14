import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type ReactNode, useState } from "react"
import { rpc } from "../../lib/api"
import { apiErrorCode, toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { CompanyAddresses } from "./CompanyAddresses"
import { CompanyMembers } from "./CompanyMembers"
import {
  buildCompanyUpdate,
  type CompanyFormValues,
  type CompanyStatus,
  companyStatuses,
  companyStatusLabel,
  type CompanyDetail as Detail,
  type FieldErrors,
  toCompanyValues,
} from "./companiesForm"

/** One company: editable record fields (version checked) plus its membership list. */
export function CompanyDetail({ id }: { id: string }) {
  const query = useQuery(rpc.admin.companies.get.queryOptions({ input: { id } }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-48 w-full" />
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
  function update<K extends keyof CompanyFormValues>(key: K, value: CompanyFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  const save = useMutation({
    mutationFn: () => rpc.admin.companies.update(buildCompanyUpdate(base, values).input),
    onSuccess: (result) => {
      const terms = values.paymentTermsDays.trim()
      setBase((current) => ({
        ...current,
        name: values.name.trim(),
        taxId: values.taxId.trim() === "" ? null : values.taxId.trim(),
        taxIdType: values.taxIdType.trim() === "" ? null : values.taxIdType.trim(),
        paymentTermsDays: terms === "" ? null : Number(terms),
        status: values.status,
        version: result.version,
      }))
      setConflict(false)
      toast.success("Company saved")
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.companies.get.key({ input: { id: company.id } }),
      })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.companies.list.key() })
    },
    onError: (error) => {
      if (apiErrorCode(error) === "CONFLICT") {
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
      toast.success(status === "approved" ? "Company approved" : "Company rejected")
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.companies.get.key({ input: { id: company.id } }),
      })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.companies.list.key() })
    },
    onError: (error) => {
      if (apiErrorCode(error) === "CONFLICT") {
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
    <div className="flex flex-col gap-4">
      <Container className="flex flex-wrap items-center gap-3">
        <Heading level="h1">{base.name}</Heading>
        {base.status === "pending" && canSave ? (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="small"
              isLoading={decision.isPending && decision.variables === "approved"}
              disabled={decision.isPending}
              onClick={() => decision.mutate("approved")}
            >
              Approve
            </Button>
            <Button
              type="button"
              size="small"
              variant="danger"
              isLoading={decision.isPending && decision.variables === "suspended"}
              disabled={decision.isPending}
              onClick={() => decision.mutate("suspended")}
            >
              Reject
            </Button>
          </div>
        ) : null}
        {canSave ? (
          <Button
            type="button"
            className={base.status === "pending" ? undefined : "ml-auto"}
            size="small"
            isLoading={save.isPending}
            onClick={submit}
          >
            Save
          </Button>
        ) : null}
      </Container>
      {conflict ? (
        <Container className="flex flex-wrap items-center gap-3">
          <Alert variant="warning">
            Someone else saved this company while you were editing. Reload to see the current
            values.
          </Alert>
          <Button type="button" variant="secondary" onClick={() => void reload()}>
            Reload
          </Button>
        </Container>
      ) : null}
      {errors.form ? (
        <Container>
          <Alert variant="error">{errors.form}</Alert>
        </Container>
      ) : null}
      <Container className="grid max-w-3xl grid-cols-2 gap-4">
        <div className="col-span-2 flex flex-col gap-1">
          <Label htmlFor="company-name">Name</Label>
          <Input
            id="company-name"
            value={values.name}
            disabled={!canSave}
            onChange={(event) => update("name", event.currentTarget.value)}
          />
          {errors.name ? <FieldError>{errors.name}</FieldError> : null}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="company-tax-id">Tax id</Label>
          <Input
            id="company-tax-id"
            value={values.taxId}
            disabled={!canSave}
            onChange={(event) => update("taxId", event.currentTarget.value)}
          />
          {errors.taxId ? <FieldError>{errors.taxId}</FieldError> : null}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="company-tax-type">Tax id type</Label>
          <Input
            id="company-tax-type"
            value={values.taxIdType}
            disabled={!canSave}
            placeholder="e.g. VKN"
            onChange={(event) => update("taxIdType", event.currentTarget.value)}
          />
          {errors.taxIdType ? <FieldError>{errors.taxIdType}</FieldError> : null}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="company-payment-terms">Payment terms (days)</Label>
          <Input
            id="company-payment-terms"
            type="number"
            min={0}
            max={3650}
            value={values.paymentTermsDays}
            disabled={!canSave}
            onChange={(event) => update("paymentTermsDays", event.currentTarget.value)}
          />
          {errors.paymentTermsDays ? <FieldError>{errors.paymentTermsDays}</FieldError> : null}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="company-status">Status</Label>
          <Select
            value={values.status}
            disabled={!canSave}
            onValueChange={(value) => update("status", value as CompanyStatus)}
          >
            <SelectTrigger id="company-status" aria-label="Status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {companyStatuses.map((status) => (
                <SelectItem key={status} value={status}>
                  {companyStatusLabel[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Container>
      <CompanyMembers companyId={base.id} members={company.members} canWrite={canSave} />
      <CompanyAddresses companyId={base.id} addresses={company.addresses} canWrite={canSave} />
    </div>
  )
}

function FieldError({ children }: { children: ReactNode }) {
  return (
    <span role="alert" className="txt-compact-xsmall text-fg-error">
      {children}
    </span>
  )
}
