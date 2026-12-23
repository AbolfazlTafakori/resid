package ir.resid.app.data.net

import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.Query

interface ResidApiService {
    @GET("healthz")
    suspend fun healthz(
        @Header("X-Override-Base-Url") overrideBaseUrl: String? = null,
        @Header("X-Dev-Override") devOverride: String? = null,
        @Header("X-Dev-Override-Code") devOverrideCode: String? = null,
    ): Response<ResponseBody>

    @POST("v1/device/pair")
    suspend fun pair(
        @Header("X-Override-Base-Url") overrideBaseUrl: String,
        @Header("X-Dev-Override") devOverride: String? = null,
        @Header("X-Dev-Override-Code") devOverrideCode: String? = null,
        @Body body: PairDeviceRequest,
    ): Response<PairDeviceResponse>

    @POST("v1/device/heartbeat")
    suspend fun heartbeat(@Body body: HeartbeatRequest): Response<HeartbeatResponse>

    @GET("v1/device/config")
    suspend fun getConfig(): Response<DeviceConfigResponse>

    @POST("v1/ingest")
    suspend fun ingest(@Body body: IngestRequest): Response<IngestResponse>

    @GET("v1/app/latest")
    suspend fun getLatestRelease(): Response<AppLatestResponse>

    @GET("dl/latest.json")
    suspend fun getPublicRelease(
        @Header("X-Override-Base-Url") baseUrl: String,
    ): Response<PublicReleaseResponse>

    @POST("v1/app/reports/connect")
    suspend fun connectReport(
        @Header("X-Override-Base-Url") baseUrl: String,
        @Body body: ReportConnectRequest,
    ): Response<ReportConnectResponse>

    @GET("v1/app/reports/sales")
    suspend fun shopSales(
        @Header("X-Override-Base-Url") baseUrl: String,
        @Header("Authorization") bearer: String,
        @Query("days") days: Int,
    ): Response<SalesReportResponse>
}
