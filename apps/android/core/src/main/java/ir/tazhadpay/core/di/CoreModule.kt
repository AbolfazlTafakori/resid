package ir.tazhadpay.core.di

import dagger.Binds
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import ir.tazhadpay.core.data.AuthRepository
import ir.tazhadpay.core.data.HybridAuthRepository
import ir.tazhadpay.core.data.HybridMerchantPortalRepository
import ir.tazhadpay.core.data.HybridOwnerOperationsRepository
import ir.tazhadpay.core.data.MerchantPortalRepository
import ir.tazhadpay.core.data.OwnerOperationsRepository
import ir.tazhadpay.core.net.CoreAuthApiService
import ir.tazhadpay.core.net.CoreNetworkFactory
import ir.tazhadpay.core.net.DynamicBaseUrlStore
import ir.tazhadpay.core.net.MerchantApiService
import ir.tazhadpay.core.net.OwnerApiService
import ir.tazhadpay.core.security.SecureSessionStore
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import javax.inject.Qualifier
import javax.inject.Singleton

@Qualifier
@Retention(AnnotationRetention.BINARY)
annotation class CoreJson

@Qualifier
@Retention(AnnotationRetention.BINARY)
annotation class CoreClient

@Qualifier
@Retention(AnnotationRetention.BINARY)
annotation class CoreRetrofit

@Module
@InstallIn(SingletonComponent::class)
object CoreNetworkModule {
    @Provides
    @Singleton
    @CoreJson
    fun provideCoreJson(): Json = CoreNetworkFactory.buildJson()

    @Provides
    @Singleton
    @CoreClient
    fun provideCoreClient(
        baseUrlStore: DynamicBaseUrlStore,
        sessionStore: SecureSessionStore,
        @CoreJson json: Json,
    ): OkHttpClient = CoreNetworkFactory.buildClient(baseUrlStore, sessionStore, json)

    @Provides
    @Singleton
    @CoreRetrofit
    fun provideCoreRetrofit(
        @CoreClient client: OkHttpClient,
        @CoreJson json: Json,
    ): Retrofit = CoreNetworkFactory.buildRetrofit(client, json)

    @Provides
    @Singleton
    fun provideCoreAuthApiService(@CoreRetrofit retrofit: Retrofit): CoreAuthApiService =
        retrofit.create(CoreAuthApiService::class.java)

    @Provides
    @Singleton
    fun provideOwnerApiService(@CoreRetrofit retrofit: Retrofit): OwnerApiService =
        retrofit.create(OwnerApiService::class.java)

    @Provides
    @Singleton
    fun provideMerchantApiService(@CoreRetrofit retrofit: Retrofit): MerchantApiService =
        retrofit.create(MerchantApiService::class.java)
}

@Module
@InstallIn(SingletonComponent::class)
abstract class CoreRepositoryModule {
    @Binds
    @Singleton
    abstract fun bindAuthRepository(impl: HybridAuthRepository): AuthRepository

    @Binds
    @Singleton
    abstract fun bindOwnerRepository(impl: HybridOwnerOperationsRepository): OwnerOperationsRepository

    @Binds
    @Singleton
    abstract fun bindMerchantRepository(impl: HybridMerchantPortalRepository): MerchantPortalRepository
}
